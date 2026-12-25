import { Suspense } from 'react';
import ManageCourse from '../../../../modules/course-management/manage-course/ManageCourse';

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ManageCourse />
    </Suspense>
  );
}