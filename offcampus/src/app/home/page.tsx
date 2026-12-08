import { redirect } from "next/navigation";

// /home was the Milestone 1 placeholder. The ride board replaced it.
export default function HomePage() {
  redirect("/board");
}
