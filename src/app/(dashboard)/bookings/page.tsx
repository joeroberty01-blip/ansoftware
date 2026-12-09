import { redirect } from "next/navigation";

// Bookings now live in Clients & Follow-ups (one page with the leads). Old
// links and notifications (/bookings, /bookings?due=1) land on that tab.
export default async function BookingsListPage(props: PageProps<"/bookings">) {
  const sp = await props.searchParams;
  redirect(sp.due === "1" ? "/follow-ups?tab=bookings&due=1" : "/follow-ups?tab=bookings");
}
