import { UnlockScreen } from "@/components/UnlockScreen";

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
  return <UnlockScreen next={safe} />;
}
