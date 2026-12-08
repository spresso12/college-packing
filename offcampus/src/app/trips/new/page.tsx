// Posting a ride now happens at the top of the Rides tab ("Where are you
// going?"), so there's one place for it. Old links here (/trips/new?to=sfo...)
// go there with the same starting values.
import { redirect } from "next/navigation";

export default async function NewTripPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; dir?: string; date?: string; earliest?: string; latest?: string }>;
}) {
  const params = await searchParams;
  const keep = new URLSearchParams();
  for (const key of ["to", "dir", "date", "earliest", "latest"] as const) {
    const value = params[key];
    if (typeof value === "string" && value.length <= 40) keep.set(key, value);
  }
  redirect(`/board${keep.size ? `?${keep}` : ""}#ride-form`);
}
