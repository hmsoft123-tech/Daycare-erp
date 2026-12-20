import { redirect } from "next/navigation";

/** Classroom photos are not offered by the school system yet; the daily care timeline is in Activity. */
export default function PhotosRedirectPage() {
  redirect("/activity");
}
