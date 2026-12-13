using System.Net.Mail;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace FragSplit;

public static class GoogleAccountAccess
{
    const string StartPath = "/api/v1/auth/google";
    const string CallbackPath = StartPath + "/callback";
    const string Scheme = GoogleDefaults.AuthenticationScheme;

    public static Uri? Configure(AuthenticationBuilder auth, IConfiguration config)
    {
        var clientId = config["GOOGLE_CLIENT_ID"];
        var secret = config["GOOGLE_CLIENT_SECRET"];
        if (string.IsNullOrWhiteSpace(clientId) || string.IsNullOrWhiteSpace(secret))
            return null;
        if (
            !Uri.TryCreate(config["PUBLIC_ORIGIN"], UriKind.Absolute, out var origin)
            || (origin.Scheme != "https" && !(origin.Scheme == "http" && origin.IsLoopback))
            || origin.AbsolutePath != "/"
            || origin.Query.Length + origin.Fragment.Length + origin.UserInfo.Length != 0
        )
            throw new InvalidOperationException("Google sign-in requires a valid PUBLIC_ORIGIN.");

        auth.AddGoogle(options =>
        {
            options.ClientId = clientId;
            options.ClientSecret = secret;
            options.CallbackPath = CallbackPath;
            options.SignInScheme = "session";
            options.RemoteAuthenticationTimeout = TimeSpan.FromMinutes(5);
            options.CorrelationCookie.SameSite = SameSiteMode.Lax;
            options.CorrelationCookie.SecurePolicy =
                origin.Scheme == "https"
                    ? CookieSecurePolicy.Always
                    : CookieSecurePolicy.SameAsRequest;
            options.Scope.Remove("profile");
            options.Events.OnCreatingTicket = context =>
            {
                if (
                    context.User.TryGetProperty("email_verified", out var verified)
                    && verified.ValueKind == JsonValueKind.True
                )
                    context.Identity!.AddClaim(new Claim("google:verified", "true"));
                if (
                    context.User.TryGetProperty("hd", out var hostedDomain)
                    && hostedDomain.ValueKind == JsonValueKind.String
                    && !string.IsNullOrWhiteSpace(hostedDomain.GetString())
                )
                    context.Identity!.AddClaim(new Claim("google:workspace", "true"));
                return Task.CompletedTask;
            };
            options.Events.OnTicketReceived = Finish;
            options.Events.OnAccessDenied = context =>
            {
                context.HandleResponse();
                context.Response.Redirect(Failure("retry", context.Properties?.RedirectUri));
                return Task.CompletedTask;
            };
            options.Events.OnRemoteFailure = context =>
            {
                context.HandleResponse();
                context.Response.Redirect(Failure("retry", context.Properties?.RedirectUri));
                return Task.CompletedTask;
            };
        });
        return origin;
    }

    public static void UsePublicOrigin(WebApplication app, Uri origin)
    {
        // Ingress terminates public TLS. Build the same callback URL in both OAuth steps
        // using store configuration, without trusting client-supplied forwarded headers.
        var host = new HostString(origin.Authority);
        app.Use(
            async (context, next) =>
            {
                if (context.Request.Path == StartPath || context.Request.Path == CallbackPath)
                {
                    if (context.Request.Host != host)
                    {
                        context.Response.StatusCode = StatusCodes.Status400BadRequest;
                        return;
                    }
                    context.Request.Scheme = origin.Scheme;
                    context.Response.Headers["Referrer-Policy"] = "no-referrer";
                }
                await next();
            }
        );
    }

    public static void Map(RouteGroupBuilder api, bool enabled)
    {
        api.MapGet("/auth/google/status", () => new { enabled });
        if (!enabled)
            return;

        api.MapGet("/auth/google", (string? next, HttpContext context) =>
            {
                if (context.User.Identity?.IsAuthenticated == true)
                    return Results.Redirect(Destination(next));
                var options = new GoogleChallengeProperties
                {
                    RedirectUri = Destination(next),
                    Prompt = "select_account",
                };
                return Results.Challenge(options, [Scheme]);
            })
            .RequireRateLimiting("google-login");
        api.MapGet("/auth/google/callback", () => Results.Redirect("/account?google=retry"))
            .RequireRateLimiting("google-login");
    }

    static string Destination(string? next) =>
        next == "/checkout"
        || (
            next?.StartsWith("/orders/", StringComparison.Ordinal) == true
            && Checkout.IsReference(next["/orders/".Length..])
        )
            ? next!
            : "/account";

    static string Failure(string reason, string? next)
    {
        var destination = Destination(next);
        return QueryHelpers.AddQueryString(
            "/account",
            new Dictionary<string, string?>
            {
                ["google"] = reason,
                ["next"] = destination == "/account" ? null : destination,
            }
        );
    }

    static async Task Finish(TicketReceivedContext context)
    {
        context.HandleResponse();
        var next = Destination(context.ReturnUri);
        var principal = context.Principal!;
        var email = principal.FindFirstValue(ClaimTypes.Email)?.Trim().ToLowerInvariant();
        var subject = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        if (
            subject is not { Length: > 0 and <= 255 }
            || email is not { Length: > 0 and <= 254 }
            || !MailAddress.TryCreate(email, out var address)
            || address.Address != email
            || !principal.HasClaim("google:verified", "true")
        )
        {
            context.Response.Redirect(Failure("email", next));
            return;
        }
        var http = context.HttpContext;
        var db = http.RequestServices.GetRequiredService<ShopDb>();
        var ct = http.RequestAborted;
        var account = await db.Accounts.SingleOrDefaultAsync(a => a.GoogleSubject == subject, ct);
        if (account == null)
        {
            // A previously verified third-party address on a Google account may no longer
            // belong to the same person. Google is authoritative for Gmail and Workspace.
            if (
                !email.EndsWith("@gmail.com", StringComparison.Ordinal)
                && !principal.HasClaim("google:workspace", "true")
            )
            {
                context.Response.Redirect(Failure("email", next));
                return;
            }
            account = await LinkOrCreate(db, email, subject, ct);
        }
        if (account is not { Role: "Customer", Enabled: true })
        {
            context.Response.Redirect(Failure("account", next));
            return;
        }
        await CustomerAccounts.SignIn(http, account);
        context.Response.Redirect(next);
    }

    static async Task<Account?> LinkOrCreate(
        ShopDb db,
        string email,
        string subject,
        CancellationToken ct
    )
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var account = await db
            .Accounts.FromSqlInterpolated(
                $"SELECT * FROM \"Accounts\" WHERE \"Email\"={email} FOR UPDATE"
            )
            .SingleOrDefaultAsync(ct);
        if (account == null)
        {
            account = new Account { Email = email, GoogleSubject = subject };
            db.Accounts.Add(account);
        }
        else
        {
            // Older accounts may have an unverified email and must be recovered with
            // their existing credentials before linking. A linked subject cannot change.
            if (
                account is not { Role: "Customer", Enabled: true, RecoveryHash: null }
                || (account.GoogleSubject != null && account.GoogleSubject != subject)
            )
                return null;
            account.GoogleSubject = subject;
        }
        try
        {
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return account;
        }
        catch (DbUpdateException e)
            when (e.InnerException
                    is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation }
            )
        {
            // Another request may create the email or link the subject concurrently.
            // A fresh Google sign-in will resolve the committed owner.
            return null;
        }
    }
}
