'use client';

import ScormReview from '../create-course/ScormReview';
import { isLearningPackage } from '../create-course/scormPackage';
import { DocumentPreview } from '../learner/LearnerDelivery';
import s from './ManageCourse.module.css';

export type PreviewTopic = {
  id: string;
  title?: string;
  type?: string;
  document?: string;
  fileKey?: string;
  file?: string;
  source?: string;
  description?: string;
  config?: string;
  completion?: string;
  completionThreshold?: string;
};

const runtimeNotices: Record<string, string> = {
  H5P: 'Interactive preview requires the H5P runtime.',
  'AI Role-Play': 'Preview requires the configured AI role-play service.',
  'AI Tutor': 'Preview requires the configured AI tutor service.',
  'Dynamic Chat Interface': 'Preview requires the configured chat service.',
  'Adaptive Learning Branch': 'Preview requires the adaptive branching runtime.',
  'Assessment': 'Open the linked assessment in its own module to preview it.',
  'E-Lab': 'Open the linked lab in its own module to preview it.',
  'Survey & Polling': 'Open the linked survey in its own module to preview it.',
  'Discussion Forum': 'Open the linked discussion in its own module.',
  'Meeting & Collaboration': 'Open the linked meeting in its own module.',
  'Calendar Event': 'Open the linked calendar event in its own module.',
  'Competency Activity': 'Open the linked competency activity in its own module.',
  'Resume Builder': 'Open the linked Resume Builder activity in its own module.',
  'Virtual Instructor-Led Training': 'Live session preview requires the configured meeting service.'
};

export default function CourseContentPreview({ topic }: { topic: PreviewTopic }) {
  const type = topic.type || '';
  const previewTopic = { ...topic, type, title: topic.title || 'Learning resource' };
  const notice = runtimeNotices[type];
  const identity = JSON.stringify([topic.id, type, topic.fileKey, topic.document, topic.source, topic.config]);

  // No learner progress key, completion callback, or interaction storage key
  // is supplied in creator mode. Interactive answers remain session-local.
  return (
    <div className={s.preview}>
      {notice ? (
        <p role="status">{notice}</p>
      ) : isLearningPackage(type) ? (
        <ScormReview key={identity} topic={previewTopic} learner={false} />
      ) : (
        <DocumentPreview key={identity} topic={previewTopic} download videoDownload />
      )}
    </div>
  );
}
