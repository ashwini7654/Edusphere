import { LessonPlayerView } from "@/components/views/LessonPlayerView";

export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseId: string; lessonId: string }>;
}) {
  const { courseId, lessonId } = await params;
  return <LessonPlayerView courseId={courseId} lessonId={lessonId} />;
}
