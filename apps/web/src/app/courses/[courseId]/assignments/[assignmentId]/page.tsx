import { AssignmentSubmissionView } from "@/components/views/AssignmentSubmissionView";

export default async function AssignmentPage({
  params,
}: {
  params: Promise<{ courseId: string; assignmentId: string }>;
}) {
  const { courseId, assignmentId } = await params;
  return (
    <AssignmentSubmissionView
      courseId={courseId}
      assignmentId={assignmentId}
    />
  );
}
