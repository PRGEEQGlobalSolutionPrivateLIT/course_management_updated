import {Suspense} from 'react';
import AllCourses from '../../../modules/course-management/all-courses/AllCourses';
export default function Page(){return <Suspense fallback={null}><AllCourses manageCategories/></Suspense>}
