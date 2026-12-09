import { getSession } from "@/lib/session";
import { ImportForm } from "@/components/ImportForm";

export default async function NewCoursePage() {
  const { user, limits } = await getSession();
  return <ImportForm userId={user.id} maxBytes={limits.maxPdfBytes} maxChars={limits.maxCourseChars} />;
}
