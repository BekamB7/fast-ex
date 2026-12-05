import OrganizationLoginForm from "@/components/public/OrganizationLoginForm";

export default async function DashboardLoginPage({ searchParams }) {
  const query = await searchParams;
  return (
    <main className="site-main">
      <OrganizationLoginForm registered={query?.registered === "1"} />
    </main>
  );
}
