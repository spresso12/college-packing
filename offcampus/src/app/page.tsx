import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

// Landing page for signed-out visitors. Signed-in users skip straight to the ride board.
export default async function LandingPage() {
  if (await getCurrentUser()) redirect("/board");

  return (
    <div className="space-y-8 pt-10">
      <section className="space-y-4">
        <h1 className="text-4xl font-extrabold leading-tight tracking-tight">
          Split the ride.
          <br />
          <span className="text-indigo-600">Meet your classmates.</span>
        </h1>
        <p className="text-lg text-slate-600">
          Post your trip to the airport or the city. We match you with verified students from your school leaving
          at the same time, so you can split an Uber or Lyft.
        </p>
        <Link href="/signin" className="btn-primary w-full text-base">
          Get started with your .edu email
        </Link>
      </section>

      <section className="grid gap-3">
        {[
          ["✈️", "Airport runs made cheap", "SFO at 5am for a third of the price."],
          ["🎓", "Students only", "Everyone is verified with a school email and photo."],
          ["🤝", "You stay in control", "Approve who joins, chat in-app, and split costs with one tap."],
        ].map(([icon, title, body]) => (
          <div key={title} className="card flex gap-3">
            <div className="text-2xl">{icon}</div>
            <div>
              <h2 className="font-semibold">{title}</h2>
              <p className="text-sm text-slate-600">{body}</p>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
