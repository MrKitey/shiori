import { Library } from "../features/library/Library";
import { RecentAnimes } from "../features/library/RecentAnimes";
import { WeeklySchedule } from "../features/schedule/WeeklySchedule";

export function HomePage() {
  return (
    <>
      <WeeklySchedule />
      <RecentAnimes />
      <Library />
    </>
  );
}
