import { AssessmentRunnerView } from "@/components/views/AssessmentRunnerView";

export default async function AssessmentPage({
  params,
}: {
  params: Promise<{ courseId: string; assessmentId: string }>;
}) {
  const { courseId, assessmentId } = await params;
  return (
    <AssessmentRunnerView courseId={courseId} assessmentId={assessmentId} />
  );
}
