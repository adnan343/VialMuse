using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FragSplit;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

[Collection("shop")]
public class GoogleSignInTests(ShopFixture fixture)
{
    const string Endpoint = "/api/v1/auth/google";
    const string Origin = "http://localhost:3000";
    const string Callback = Endpoint + "/callback";

    sealed record Identity(string Sub, string Email, bool Verified = true, string? Domain = null);

    sealed class GoogleBackchannel : HttpMessageHandler
    {
        public required Identity User { get; set; }

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken ct
        )
        {
            if (request.RequestUri!.Host == "oauth2.googleapis.com")
            {
                var form = QueryHelpers.ParseQuery(await request.Content!.ReadAsStringAsync(ct));
                Assert.Equal(Origin + Callback, form["redirect_uri"]);
                Assert.False(string.IsNullOrEmpty(form["code_verifier"]));
                return new(HttpStatusCode.OK)
                {
                    Content = JsonContent.Create(
                        new { access_token = "test-token", token_type = "Bearer" }
                    ),
                };
            }
            Assert.Equal("www.googleapis.com", request.RequestUri.Host);
            Assert.Equal("test-token", request.Headers.Authorization?.Parameter);
            return new(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(
                    new
                    {
                        sub = User.Sub,
                        email = User.Email,
                        email_verified = User.Verified,
                        hd = User.Domain,
                    }
                ),
            };
        }
    }

    static HttpClient Device(WebApplicationFactory<Program> host) =>
        host.CreateClient(
            new WebApplicationFactoryClientOptions
            {
                BaseAddress = new Uri(Origin),
                AllowAutoRedirect = false,
            }
        );

    static async Task<string> Start(HttpClient client, string next)
    {
        using var response = await client.GetAsync(
            Endpoint + "?next=" + Uri.EscapeDataString(next)
        );
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        var location = response.Headers.Location!;
        Assert.Equal("accounts.google.com", location.Host);
        var query = QueryHelpers.ParseQuery(location.Query);
        Assert.Equal(Origin + Callback, query["redirect_uri"]);
        Assert.Equal("S256", query["code_challenge_method"]);
        return Callback
            + "?code=test-code&state="
            + Uri.EscapeDataString(query["state"].ToString());
    }

    static async Task<JsonElement> Session(HttpClient client) =>
        await client.GetFromJsonAsync<JsonElement>("/api/v1/auth/session");

    [Fact]
    public async Task GoogleCreatesAndLinksOnlyEligibleCustomerAccounts()
    {
        var first = new Identity(Guid.NewGuid().ToString("N"), $"{Guid.NewGuid():N}@gmail.com");
        var legacy = $"{Guid.NewGuid():N}@gmail.com";
        var existing = $"{Guid.NewGuid():N}@gmail.com";
        await fixture.Db(async db =>
        {
            db.Accounts.Add(new Account { Email = legacy, RecoveryHash = "legacy" });
            db.Accounts.Add(new Account { Email = existing, Hash = "existing" });
            return await db.SaveChangesAsync();
        });

        using var google = new GoogleBackchannel { User = first };
        using var host = fixture.WithWebHostBuilder(builder =>
            builder.ConfigureServices(services =>
                services.Configure<GoogleOptions>(GoogleDefaults.AuthenticationScheme, options =>
                    options.BackchannelHttpHandler = google
                )
            )
        );
        var credentials = new Dictionary<string, string>
        {
            ["GOOGLE_CLIENT_ID"] = "test-client",
            ["GOOGLE_CLIENT_SECRET"] = "test-secret",
        };
        var original = credentials.Keys.ToDictionary(
            key => key,
            Environment.GetEnvironmentVariable
        );
        HttpClient client;
        try
        {
            foreach (var (key, value) in credentials)
                Environment.SetEnvironmentVariable(key, value);
            client = Device(host);
        }
        finally
        {
            foreach (var (key, value) in original)
                Environment.SetEnvironmentVariable(key, value);
        }

        using (client)
        using (var second = Device(host))
        {
            Assert.True(
                (await client.GetFromJsonAsync<JsonElement>(Endpoint + "/status"))
                    .GetProperty("enabled")
                    .GetBoolean()
            );
            var callback = await Start(client, "/checkout");
            using var unmatchedBrowser = await second.GetAsync(callback);
            Assert.Equal(
                "/account?google=retry&next=%2Fcheckout",
                unmatchedBrowser.Headers.Location!.OriginalString
            );
            using var complete = await client.GetAsync(callback);
            Assert.Equal("/checkout", complete.Headers.Location!.OriginalString);
            var session = await Session(client);
            Assert.Equal("Customer", session.GetProperty("role").GetString());
            Assert.Equal(first.Email, session.GetProperty("email").GetString());
            var id = session.GetProperty("id").GetInt32();
            Assert.Equal(
                HttpStatusCode.OK,
                (await client.GetAsync("/api/v1/account/cart")).StatusCode
            );

            using var returning = await second.GetAsync(await Start(second, "//elsewhere.invalid"));
            Assert.Equal("/account", returning.Headers.Location!.OriginalString);
            Assert.Equal(id, (await Session(second)).GetProperty("id").GetInt32());
        }

        using (var cancelled = Device(host))
        {
            var callback = (await Start(cancelled, "/checkout")).Replace(
                "code=test-code",
                "error=access_denied"
            );
            using var response = await cancelled.GetAsync(callback);
            Assert.Equal(
                "/account?google=retry&next=%2Fcheckout",
                response.Headers.Location!.OriginalString
            );
            Assert.Equal(
                JsonValueKind.Null,
                (await Session(cancelled)).GetProperty("role").ValueKind
            );
        }

        google.User = new Identity(Guid.NewGuid().ToString("N"), existing);
        using (var verifiedCustomer = Device(host))
        {
            var id = await fixture.Db(db =>
                db.Accounts.Where(a => a.Email == existing).Select(a => a.Id).SingleAsync()
            );
            const string order = "/orders/VM-00000000000000000001";
            using var linked = await verifiedCustomer.GetAsync(
                await Start(verifiedCustomer, order)
            );
            Assert.Equal(order, linked.Headers.Location!.OriginalString);
            Assert.Equal(id, (await Session(verifiedCustomer)).GetProperty("id").GetInt32());
        }

        foreach (
            var attempt in new[]
            {
                (Email: existing, Verified: true, Reason: "account"),
                (Email: legacy, Verified: true, Reason: "account"),
                (Email: first.Email, Verified: false, Reason: "email"),
                (Email: "third-party@example.test", Verified: true, Reason: "email"),
            }
        )
        {
            google.User = new Identity(
                Guid.NewGuid().ToString("N"),
                attempt.Email,
                attempt.Verified
            );
            using var guest = Device(host);
            using var rejected = await guest.GetAsync(await Start(guest, "/checkout"));
            Assert.Contains("google=" + attempt.Reason, rejected.Headers.Location!.OriginalString);
            Assert.Contains("next=%2Fcheckout", rejected.Headers.Location.OriginalString);
            Assert.Equal(JsonValueKind.Null, (await Session(guest)).GetProperty("role").ValueKind);
        }

        using var admin = Device(host);
        google.User = new Identity(
            Guid.NewGuid().ToString("N"),
            fixture.AdminCredentials().Email,
            Domain: "example.test"
        );
        using var adminResult = await admin.GetAsync(await Start(admin, "/account"));
        Assert.Equal("/account?google=account", adminResult.Headers.Location!.OriginalString);
        Assert.Equal(JsonValueKind.Null, (await Session(admin)).GetProperty("role").ValueKind);
    }
}
