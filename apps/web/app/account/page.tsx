import { CustomerAccount } from "@/components/CustomerAccount";
import { approvedAccountDestination } from "@/lib/account";
import { api } from "@/lib/shop";
export const metadata = {
  title: "My account",
  robots: { index: false, follow: false },
};
export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{
    google?: string | string[];
    next?: string | string[];
  }>;
}) {
  const [{ enabled }, query] = await Promise.all([
    api<{ enabled: boolean }>("/auth/google/status"),
    searchParams,
  ]);
  const next = approvedAccountDestination(
    typeof query.next === "string" ? query.next : null,
  );
  const googleError =
    query.google === "email"
      ? "Use a Gmail or Google Workspace account, or sign in with your email and password."
      : query.google === "account"
        ? "This Google account couldn’t be linked. If you already have a VialMuse account, sign in with your password or reset it first."
        : query.google === "retry"
          ? "Google sign-in didn’t finish. Try again or sign in with your password."
          : "";
  return (
    <main id="main" className="wrap narrow section account-page">
      <h1>My account</h1>
      <CustomerAccount
        googleUrl={
          enabled
            ? "/api/v1/auth/google?" + new URLSearchParams({ next })
            : null
        }
        googleError={googleError}
      />
    </main>
  );
}
