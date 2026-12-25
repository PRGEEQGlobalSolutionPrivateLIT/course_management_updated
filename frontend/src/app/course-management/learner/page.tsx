import {Suspense} from 'react';
import LearnerDelivery from '../../../modules/course-management/learner/LearnerDelivery';

export default function Page(){
  return <Suspense fallback={<p>Opening learning dashboard…</p>}>
    <LearnerDelivery/>
  </Suspense>;
}
