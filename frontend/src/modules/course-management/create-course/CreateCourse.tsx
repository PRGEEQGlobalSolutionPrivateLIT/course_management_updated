'use client';
import {useEffect,useState,useRef,Children,Fragment,isValidElement,cloneElement,type ReactElement,type ReactNode,type CSSProperties} from 'react';
import type JSZip from 'jszip';
import {isLearningPackage,prepareScormUpload,scormInfo} from './scormPackage';
import ScormReview from './ScormReview';
import {createPortal} from 'react-dom';
import Link from 'next/link';import {useRouter} from 'next/navigation';
import Header from '../components/Header';import Sidebar from '../components/Sidebar';import {readSession,isAdmin} from '../config/access';import {load,save,permitted,type Data,type RecordRow} from '../../foundation/store';
import {setupKey} from '../../administration/registry';
import { hasProductCards, productReviewHtml } from "../../content-management/text-editor/ProductCard";
import { DocumentMaps } from "../../content-management/text-editor/DynamicMap";
import TextEditor,{type TextEditorValue} from '../../content-management/text-editor/TextEditor';
import {resources,accessible} from '../content-library/repository';
import {groups as baseGroups,fileTypes,textTypes,urlTypes,editorTypes,moduleRoutes,packageTypes,id,fresh,moduleOutcomeKey,completionRulesFor,defaultCompletionRule,requiresCompletionThreshold,defaultCompletionThreshold,completionThresholdLabel,resolveCompletionRule,resolveCompletionThreshold,completionRuleError,isManualCompletion,type Draft,type Topic} from './content';import s from './CreateCourse.module.css';
import CourseStructureTree from './CourseStructureTree';
import {ROOT,groupsFor,structureTree,flattenTree,normalizeStructure,deleteNodes,addNode,type StructureChange} from './courseStructure';
import {readDocument,storePdf,readPdf,storeLearningDocument,hydrateLearningDocuments,storeCourseDraft,readCourseDraft,compactCourseDocuments,type SavedDocument} from './learningDocument';
const groups:Record<string,string[]>={...baseGroups,Interactive:Array.from(new Set([...(baseGroups.Interactive||[]),'H5P']))};
type TemplateField=[string,string,string];
const extendedTemplates:Record<string,{steps:string[];names:string[];fields:Record<number,TemplateField[]>}>={
  "Live Masterclass": {
    "steps": [
      "Template",
      "Masterclass Details",
      "Image & Card",
      "Sessions & Resources",
      "Attendance & Evaluation",
      "Masterclass Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Session",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "liveType",
          "Masterclass type *",
          "Expert Lecture|Guest Lecture|Workshop|Webinar|Seminar|Demonstration"
        ],
        [
          "liveObjectives",
          "Masterclass objectives *",
          "textarea"
        ],
        [
          "liveAudience",
          "Target audience",
          "text"
        ],
        [
          "liveResources",
          "Required resources",
          "textarea"
        ],
        [
          "livePlatform",
          "Default meeting platform *",
          "NeuroLXP Meeting & Collaboration|Zoom|Microsoft Teams|Google Meet|Webex|Other"
        ]
      ],
      "4": [
        [
          "liveAttendance",
          "Attendance required *",
          "Yes|No"
        ],
        [
          "liveMinimum",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "liveEvaluation",
          "Evaluation method *",
          "Attendance|Assessment|Combined|Faculty verification"
        ],
        [
          "liveParticipation",
          "Participation criteria",
          "textarea"
        ]
      ],
      "5": [
        [
          "liveRecording",
          "Recording required",
          "Yes|No"
        ],
        [
          "livePrework",
          "Pre-session learning required",
          "Yes|No"
        ],
        [
          "liveMissed",
          "Missed session policy",
          "Recording|Reschedule|Faculty verification"
        ],
        [
          "liveCompletion",
          "Completion requirement *",
          "Attendance|Assessment|Combined"
        ],
        [
          "liveHost",
          "Host / co-host role",
          "text"
        ],
        [
          "liveCapacity",
          "Session capacity",
          "positive"
        ],
        [
          "liveRegistration",
          "Registration method",
          "Open|Invite only|Approval required"
        ],
        [
          "liveReminders",
          "Reminder schedule",
          "text"
        ]
      ]
    }
  },
  "Video Course": {
    "steps": [
      "Template",
      "Course Metadata",
      "Image & Card",
      "Lessons & Content",
      "Assessment & Completion",
      "Learning Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Lesson",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "selfFormat",
          "Learning format *",
          "Video-based|Reading-based|Interactive|Microlearning|Mixed content"
        ],
        [
          "selfObjectives",
          "Learning objectives *",
          "textarea"
        ],
        [
          "selfEffort",
          "Estimated learning effort (hours) *",
          "positive"
        ],
        [
          "selfWeekly",
          "Recommended weekly effort (hours)",
          "positive"
        ],
        [
          "selfBenefits",
          "Expected learning benefits",
          "textarea"
        ],
        [
          "selfReadiness",
          "Learner readiness",
          "textarea"
        ],
        [
          "selfResources",
          "Required software / resources",
          "textarea"
        ]
      ],
      "4": [
        [
          "selfAssessment",
          "Assessment strategy *",
          "None|Module quiz|Final assessment|Both"
        ],
        [
          "selfCompletion",
          "Minimum content completion (%) *",
          "percent"
        ],
        [
          "selfMandatory",
          "Mandatory lessons required",
          "Yes|No"
        ],
        [
          "selfWatch",
          "Minimum video watch (%)",
          "percent"
        ]
      ],
      "5": [
        [
          "selfSequence",
          "Learning sequence *",
          "Free|Sequential|Custom dependency"
        ],
        [
          "selfResume",
          "Resume learning",
          "Yes|No"
        ],
        [
          "selfPace",
          "Learning pace",
          "Flexible|Recommended weekly pace"
        ],
        [
          "selfNotes",
          "Notes allowed",
          "Yes|No"
        ],
        [
          "selfBookmarks",
          "Bookmarks allowed",
          "Yes|No"
        ],
        [
          "selfDownload",
          "Resource download allowed",
          "Yes|No"
        ],
        [
          "selfRevisit",
          "Revisit completed content",
          "Yes|No"
        ],
        [
          "selfRule",
          "Completion requirement *",
          "Content|Assessment|Combined"
        ]
      ]
    }
  },
  "Project & Research": {
    "steps": [
      "Template",
      "Project Details",
      "Image & Card",
      "Phases & Milestones",
      "Deliverables & Evaluation",
      "Project Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Phase",
      "Milestone",
      "Deliverable"
    ],
    "fields": {
      "1": [
        [
          "projectType",
          "Project type *",
          "Mini Project|Major Project|Capstone|Research Project|Dissertation|Industry Project|Community Project"
        ],
        [
          "projectDomain",
          "Project domain *",
          "text"
        ],
        [
          "projectProblem",
          "Problem statement *",
          "textarea"
        ],
        [
          "projectObjectives",
          "Project objectives *",
          "textarea"
        ],
        [
          "projectScope",
          "Project scope *",
          "textarea"
        ],
        [
          "projectExpected",
          "Expected outcomes *",
          "textarea"
        ],
        [
          "projectMethod",
          "Proposed methodology",
          "textarea"
        ],
        [
          "projectMode",
          "Participation mode *",
          "Individual|Team|Both"
        ],
        [
          "projectMin",
          "Minimum team size",
          "positive"
        ],
        [
          "projectMax",
          "Maximum team size",
          "positive"
        ],
        [
          "projectResources",
          "Required tools & resources",
          "textarea"
        ],
        [
          "projectEthics",
          "Research ethics guidelines",
          "textarea"
        ],
        [
          "projectIndustry",
          "Industry collaboration",
          "Yes|No"
        ]
      ],
      "4": [
        [
          "projectStrategy",
          "Evaluation strategy *",
          "Milestone-based|Final project|Combined"
        ],
        [
          "projectEvaluation",
          "Evaluation method *",
          "Rubric|Faculty review|Panel evaluation|Viva"
        ],
        [
          "projectIndividual",
          "Individual contribution evaluation",
          "Yes|No"
        ],
        [
          "projectPeer",
          "Peer evaluation",
          "Yes|No"
        ],
        [
          "projectOriginal",
          "Originality verification required",
          "Yes|No"
        ],
        [
          "projectPresentation",
          "Final presentation required",
          "Yes|No"
        ],
        [
          "projectReport",
          "Project report required",
          "Yes|No"
        ],
        [
          "projectRubric",
          "Evaluation rubric / criteria",
          "textarea"
        ],
        [
          "projectDeadline",
          "Final submission deadline",
          "date"
        ]
      ],
      "5": [
        [
          "projectMentor",
          "Mentoring required",
          "Yes|No"
        ],
        [
          "projectFrequency",
          "Mentor review frequency",
          "Weekly|Fortnightly|Milestone-based"
        ],
        [
          "projectTeam",
          "Team formation policy",
          "Learner selected|Faculty assigned|Both"
        ],
        [
          "projectDependency",
          "Milestone dependency",
          "Sequential|Independent"
        ],
        [
          "projectRevision",
          "Resubmission allowed",
          "Yes|No"
        ],
        [
          "projectRepository",
          "Repository required",
          "Yes|No"
        ],
        [
          "projectIP",
          "Intellectual property policy",
          "textarea"
        ],
        [
          "projectCompletion",
          "Completion requirement *",
          "Deliverables|Final approval|Evaluation pass|Combined"
        ]
      ]
    }
  },
  "Skill & Certification": {
    "steps": [
      "Template",
      "Skill Course Details",
      "Image & Card",
      "Skills & Practice",
      "Competency & Certification",
      "Skill Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Skill",
      "Lesson",
      "Practice"
    ],
    "fields": {
      "1": [
        [
          "skillDomain",
          "Skill domain *",
          "text"
        ],
        [
          "skillCategory",
          "Skill category *",
          "text"
        ],
        [
          "skillObjectives",
          "Skill objectives *",
          "textarea"
        ],
        [
          "skillRoles",
          "Target job roles",
          "textarea"
        ],
        [
          "skillTargets",
          "Target skills *",
          "textarea"
        ],
        [
          "skillEntry",
          "Entry proficiency",
          "Awareness|Beginner|Intermediate|Advanced|Expert"
        ],
        [
          "skillTarget",
          "Target proficiency *",
          "Awareness|Beginner|Intermediate|Advanced|Expert"
        ],
        [
          "skillIndustry",
          "Industry alignment",
          "text"
        ],
        [
          "skillCertificate",
          "Certification type *",
          "No certificate|Institution certificate|Professional development|External certification preparation"
        ],
        [
          "skillReference",
          "External certification reference",
          "text"
        ],
        [
          "skillResources",
          "Tools & technologies",
          "textarea"
        ],
        [
          "skillBenefits",
          "Career benefits",
          "textarea"
        ]
      ],
      "4": [
        [
          "skillCompetency",
          "Competency name / reference *",
          "text"
        ],
        [
          "skillEvaluation",
          "Evaluation method *",
          "Quiz|Practical|Project|Observation"
        ],
        [
          "skillAchievement",
          "Minimum achievement (%) *",
          "percent"
        ],
        [
          "skillEvidence",
          "Evidence required",
          "Yes|No"
        ],
        [
          "skillMandatory",
          "Mandatory competency",
          "Yes|No"
        ],
        [
          "skillCredential",
          "Certificate template reference",
          "text"
        ],
        [
          "skillBadge",
          "Badge template reference",
          "text"
        ],
        [
          "skillValidity",
          "Certificate validity",
          "Lifetime|Fixed duration"
        ],
        [
          "skillValidityMonths",
          "Validity (months)",
          "positive"
        ],
        [
          "skillRenewal",
          "Renewal method",
          "None|Reassessment|Refresher course|Verification"
        ],
        [
          "skillIssuance",
          "Issuance rule",
          "Automatic|Approval required"
        ],
        [
          "skillRubric",
          "Practical skill evaluation criteria",
          "textarea"
        ]
      ],
      "5": [
        [
          "skillPractice",
          "Practice mode *",
          "Guided|Independent|Mixed"
        ],
        [
          "skillReassessment",
          "Reassessment allowed",
          "Yes|No"
        ],
        [
          "skillAttempts",
          "Maximum reassessment attempts",
          "positive"
        ],
        [
          "skillProgress",
          "Skill progress visibility",
          "Yes|No"
        ],
        [
          "skillSharing",
          "Credential sharing allowed",
          "Yes|No"
        ],
        [
          "skillCompletion",
          "Completion requirement *",
          "Content|Competency|Assessment|Combined"
        ],
        [
          "skillPolicy",
          "Certification policy",
          "textarea"
        ]
      ]
    }
  },
  "Blended Learning": {
    "steps": [
      "Template",
      "Blended Course Details",
      "Image & Card",
      "Theory & Practicals",
      "Assessment & Outcomes",
      "Blended Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Unit",
      "Lesson",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "blendModel",
          "Blended learning model *",
          "Flipped classroom|Rotation|Hybrid|Flex|Custom"
        ],
        [
          "blendObjectives",
          "Learning objectives *",
          "textarea"
        ],
        [
          "blendClass",
          "Classroom distribution (%) *",
          "percent"
        ],
        [
          "blendSelf",
          "Self-paced distribution (%) *",
          "percent"
        ],
        [
          "blendLive",
          "Live online distribution (%) *",
          "percent"
        ],
        [
          "blendLab",
          "Laboratory distribution (%) *",
          "percent"
        ],
        [
          "blendResources",
          "Required software & resources",
          "textarea"
        ],
        [
          "blendClassReq",
          "Classroom requirements",
          "textarea"
        ],
        [
          "blendOnlineReq",
          "Online learning requirements",
          "textarea"
        ],
        [
          "blendLabReq",
          "Laboratory requirements",
          "textarea"
        ]
      ],
      "4": [
        [
          "blendStrategy",
          "Assessment strategy *",
          "Theory|Practical|Combined"
        ],
        [
          "blendTheoryWeight",
          "Theory weight (%) *",
          "percent"
        ],
        [
          "blendPracticalWeight",
          "Practical weight (%) *",
          "percent"
        ],
        [
          "blendClassAttendance",
          "Minimum classroom attendance (%)",
          "percent"
        ],
        [
          "blendLiveAttendance",
          "Minimum live attendance (%)",
          "percent"
        ],
        [
          "blendOnlineCompletion",
          "Minimum online completion (%)",
          "percent"
        ],
        [
          "blendPracticalRequired",
          "Practical completion required",
          "Yes|No"
        ],
        [
          "blendTheoryPass",
          "Theory passing (%)",
          "percent"
        ],
        [
          "blendPracticalPass",
          "Practical passing (%)",
          "percent"
        ]
      ],
      "5": [
        [
          "blendSequence",
          "Learning sequence *",
          "Free|Sequential|Custom"
        ],
        [
          "blendTheoryFirst",
          "Theory before practical",
          "Yes|No"
        ],
        [
          "blendPreclass",
          "Pre-class learning required",
          "Yes|No"
        ],
        [
          "blendRecording",
          "Live recording required",
          "Yes|No"
        ],
        [
          "blendSupervision",
          "Practical supervision",
          "Faculty supervised|Independent|Mixed"
        ],
        [
          "blendMissed",
          "Missed session policy",
          "Recording|Reschedule|Faculty verification"
        ],
        [
          "blendCompletion",
          "Completion requirement *",
          "Activities|Assessment|Combined"
        ],
        [
          "blendPolicy",
          "Blended learning policy",
          "textarea"
        ]
      ]
    }
  },
  "Custom Template": {
    "steps": [
      "Template",
      "Course Configuration",
      "Image & Card",
      "Custom Structure",
      "Assessment & Completion",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Chapter",
      "Lesson",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "customPurpose",
          "Course purpose",
          "textarea"
        ],
        [
          "customAudience",
          "Target learners",
          "text"
        ],
        [
          "customObjectives",
          "Learning objectives",
          "textarea"
        ],
        [
          "customSchedule",
          "Schedule pattern",
          "Flexible|Daily|Weekly|Monthly|Fixed schedule"
        ]
      ],
      "4": [
        [
          "customEvaluation",
          "Evaluation method",
          "Assessment|Activity completion|Competency demonstration|Attendance|Combined|Not required"
        ],
        [
          "customCompetencies",
          "Target competencies",
          "textarea"
        ],
        [
          "customAttendance",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "customCertification",
          "Certification requirement",
          "None|Completion certificate|Competency certificate"
        ]
      ],
      "5": [
        [
          "customReusable",
          "Reusable course structure",
          "Yes|No"
        ],
        [
          "customRelease",
          "Content release",
          "All at once|Sequential|Scheduled"
        ],
        [
          "customInstructions",
          "Additional instructions",
          "textarea"
        ]
      ]
    }
  },
  "Academic & Curriculum": {
    "steps": [
      "Template",
      "Academic Metadata",
      "Image & Card",
      "Curriculum & Content",
      "Assessment & Outcomes",
      "Academic Settings",
      "Review & Publish"
    ],
    "names": [
      "Unit",
      "Topic",
      "Subtopic"
    ],
    "fields": {
      "1": [
        [
          "academicDepartment",
          "Department / discipline",
          "text"
        ],
        [
          "academicRegulation",
          "Academic regulation / curriculum version",
          "text"
        ],
        [
          "academicSemester",
          "Semester / term",
          "text"
        ],
        [
          "academicCourseCategory",
          "Curriculum course category",
          "Core|Elective|Foundation|Specialisation|Open elective|Audit|Other"
        ],
        [
          "academicSyllabusVersion",
          "Syllabus version",
          "text"
        ],
        [
          "academicApprovalReference",
          "Syllabus approval reference",
          "text"
        ]
      ],
      "4": [
        [
          "academicAttendance",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "academicEvaluation",
          "Evaluation method",
          "Internal and external|Continuous assessment|Practical|Project|Combined"
        ],
        [
          "academicRubric",
          "Evaluation / rubric reference",
          "textarea"
        ]
      ],
      "5": [
        [
          "academicYear",
          "Academic year",
          "text"
        ],
        [
          "academicTerm",
          "Offering term default",
          "text"
        ],
        [
          "academicBatch",
          "Batch / class / section reference",
          "text"
        ],
        [
          "academicFaculty",
          "Faculty / teaching assistant requirements",
          "textarea"
        ],
        [
          "academicApproval",
          "Syllabus approval requirements",
          "textarea"
        ]
      ]
    }
  },
  "Bootcamp & Intensive": {
    "steps": [
      "Template",
      "Bootcamp Details",
      "Image & Card",
      "Training Schedule",
      "Skills & Evaluation",
      "Cohort Settings",
      "Review & Publish"
    ],
    "names": [
      "Week",
      "Day",
      "Session",
      "Task"
    ],
    "fields": {
      "1": [
        [
          "bootDomain",
          "Training domain *",
          "text"
        ],
        [
          "bootRole",
          "Target job role",
          "text"
        ],
        [
          "bootEntry",
          "Entry proficiency",
          "Beginner|Intermediate|Advanced"
        ],
        [
          "bootTarget",
          "Target proficiency",
          "Beginner|Intermediate|Advanced|Job ready"
        ],
        [
          "bootHours",
          "Training hours per day",
          "positive"
        ],
        [
          "bootDays",
          "Working days / schedule",
          "text"
        ],
        [
          "bootTools",
          "Tools and technologies",
          "textarea"
        ],
        [
          "bootObjectives",
          "Learning objectives",
          "textarea"
        ]
      ],
      "4": [
        [
          "bootDaily",
          "Daily assessment",
          "Yes|No"
        ],
        [
          "bootWeekly",
          "Weekly assessment",
          "Yes|No"
        ],
        [
          "bootCapstone",
          "Capstone project required",
          "Yes|No"
        ],
        [
          "bootSkill",
          "Target skills / competency criteria",
          "textarea"
        ],
        [
          "bootAttendance",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "bootEvidence",
          "Assessment and portfolio evidence",
          "textarea"
        ]
      ],
      "5": [
        [
          "bootCohort",
          "Cohort / batch reference",
          "text"
        ],
        [
          "bootTrainer",
          "Trainer / mentor requirements",
          "textarea"
        ],
        [
          "bootTimetable",
          "Timetable and session rules",
          "textarea"
        ],
        [
          "bootPlacement",
          "Placement / career support",
          "Yes|No"
        ],
        [
          "bootGraduation",
          "Graduation requirements",
          "textarea"
        ]
      ]
    }
  },
  "Onboarding & Orientation": {
    "steps": [
      "Template",
      "Orientation Details",
      "Image & Card",
      "Onboarding Activities",
      "Verification & Completion",
      "Onboarding Settings",
      "Review & Publish"
    ],
    "names": [
      "Day",
      "Module",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "onboardType",
          "Orientation type *",
          "Employee onboarding|Student induction|Volunteer orientation|Partner orientation|Other"
        ],
        [
          "onboardGroup",
          "Target department / group",
          "text"
        ],
        [
          "onboardRole",
          "Target role",
          "text"
        ],
        [
          "onboardObjectives",
          "Orientation objectives",
          "textarea"
        ],
        [
          "onboardMandatory",
          "Mandatory onboarding",
          "Yes|No"
        ],
        [
          "onboardJoining",
          "Joining date / start reference",
          "date"
        ]
      ],
      "4": [
        [
          "onboardCheck",
          "Checklist completion required",
          "Yes|No"
        ],
        [
          "onboardVerification",
          "Verification method",
          "Self acknowledgement|Supervisor verification|Assessment|Combined"
        ],
        [
          "onboardEvidence",
          "Documents / evidence required",
          "textarea"
        ],
        [
          "onboardPass",
          "Minimum achievement (%)",
          "percent"
        ]
      ],
      "5": [
        [
          "onboardAuto",
          "Auto-enrolment rule",
          "Manual|On joining|Role-based|Group-based"
        ],
        [
          "onboardRelease",
          "Release pattern",
          "All at once|Day-wise|On joining|Sequential"
        ],
        [
          "onboardReminder",
          "Reminder schedule",
          "text"
        ],
        [
          "onboardEscalation",
          "Escalation / supervisor role",
          "text"
        ]
      ]
    }
  },
  "Compliance & Mandatory": {
    "steps": [
      "Template",
      "Compliance Details",
      "Image & Card",
      "Policies & Content",
      "Compliance Evaluation",
      "Compliance Settings",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Policy",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "complianceCategory",
          "Compliance category *",
          "Safety|Ethics|Data protection|Security|Regulatory|HR policy|Other"
        ],
        [
          "complianceAuthority",
          "Regulatory / policy authority",
          "text"
        ],
        [
          "complianceRef",
          "Policy reference",
          "text"
        ],
        [
          "complianceVersion",
          "Policy version",
          "text"
        ],
        [
          "complianceAudience",
          "Target audience",
          "text"
        ],
        [
          "complianceMandatory",
          "Mandatory training",
          "Yes|No"
        ],
        [
          "complianceEffective",
          "Effective date",
          "date"
        ],
        [
          "complianceRenewal",
          "Renewal frequency",
          "One time|Monthly|Quarterly|Half-yearly|Annually|Custom"
        ]
      ],
      "4": [
        [
          "complianceAssessment",
          "Assessment requirement",
          "Yes|No"
        ],
        [
          "complianceAcknowledgement",
          "Policy acknowledgement required",
          "Yes|No"
        ],
        [
          "complianceAttempts",
          "Maximum attempts",
          "positive"
        ],
        [
          "complianceEvidence",
          "Evidence / audit requirement",
          "textarea"
        ],
        [
          "complianceValidity",
          "Certificate validity (months)",
          "positive"
        ],
        [
          "complianceCertificate",
          "Certificate required",
          "Yes|No"
        ]
      ],
      "5": [
        [
          "complianceOwner",
          "Compliance owner / responsible role",
          "text"
        ],
        [
          "complianceDeadline",
          "Completion deadline",
          "date"
        ],
        [
          "complianceReminder",
          "Reminder schedule",
          "text"
        ],
        [
          "complianceEscalation",
          "Escalation policy",
          "textarea"
        ],
        [
          "complianceAudit",
          "Audit / retention instructions",
          "textarea"
        ]
      ]
    }
  },
  "Awareness & Outreach": {
    "steps": [
      "Template",
      "Programme Details",
      "Image & Card",
      "Themes & Activities",
      "Learning & Impact",
      "Programme Settings",
      "Review & Publish"
    ],
    "names": [
      "Theme",
      "Session",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "outreachInitiative",
          "Programme / initiative name",
          "text"
        ],
        [
          "outreachAudience",
          "Target beneficiaries *",
          "text"
        ],
        [
          "outreachRegion",
          "Region / community",
          "text"
        ],
        [
          "outreachAccess",
          "Accessibility / language requirements",
          "textarea"
        ],
        [
          "outreachObjective",
          "Awareness and social objectives",
          "textarea"
        ],
        [
          "outreachSponsor",
          "Sponsor / funding reference",
          "text"
        ]
      ],
      "4": [
        [
          "outreachAttendance",
          "Attendance required",
          "Yes|No"
        ],
        [
          "outreachSurvey",
          "Survey / feedback required",
          "Yes|No"
        ],
        [
          "outreachImpact",
          "Impact indicators",
          "textarea"
        ],
        [
          "outreachEvidence",
          "Participation / impact evidence",
          "textarea"
        ]
      ],
      "5": [
        [
          "outreachFacilitator",
          "Facilitator / field coordinator role",
          "text"
        ],
        [
          "outreachLocation",
          "Delivery location",
          "text"
        ],
        [
          "outreachRegistration",
          "Registration method",
          "Open|Invitation|Manual registration"
        ],
        [
          "outreachOffline",
          "Offline learning requirements",
          "textarea"
        ],
        [
          "outreachReporting",
          "Reporting requirements",
          "textarea"
        ]
      ]
    }
  },
  "Microlearning": {
    "steps": [
      "Template",
      "Learning Details",
      "Image & Card",
      "Learning Activities",
      "Knowledge Check",
      "Learning Settings",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Lesson",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "microObjective",
          "Focused learning objective *",
          "textarea"
        ],
        [
          "microFocus",
          "Focused topic",
          "text"
        ],
        [
          "microTakeaway",
          "Key takeaway",
          "textarea"
        ],
        [
          "microMinutes",
          "Target duration per activity (minutes)",
          "positive"
        ],
        [
          "microDifficulty",
          "Difficulty",
          "Beginner|Intermediate|Advanced"
        ]
      ],
      "4": [
        [
          "microQuiz",
          "Knowledge check",
          "None|Quick quiz|Reflection|Practice activity"
        ],
        [
          "microFeedback",
          "Feedback method",
          "Immediate|After completion|Facilitator feedback"
        ],
        [
          "microRetention",
          "Retention / reinforcement strategy",
          "textarea"
        ],
        [
          "microPass",
          "Knowledge check passing (%)",
          "percent"
        ]
      ],
      "5": [
        [
          "microRelease",
          "Release pattern",
          "On demand|Daily|Weekly|Scheduled"
        ],
        [
          "microRepeat",
          "Repeat learning allowed",
          "Yes|No"
        ],
        [
          "microReminders",
          "Reminder frequency",
          "text"
        ],
        [
          "microMobile",
          "Mobile / offline requirements",
          "textarea"
        ]
      ]
    }
  },
  "Internship & Apprenticeship": {
    "steps": [
      "Template",
      "Internship Details",
      "Image & Card",
      "Tasks & Milestones",
      "Evidence & Evaluation",
      "Workplace Settings",
      "Review & Publish"
    ],
    "names": [
      "Phase",
      "Week",
      "Task",
      "Evidence"
    ],
    "fields": {
      "1": [
        [
          "internType",
          "Workplace learning type *",
          "Internship|Apprenticeship|Industrial training|Field placement|Work integrated learning"
        ],
        [
          "internOrg",
          "Host organisation / industry",
          "text"
        ],
        [
          "internDept",
          "Department and role",
          "text"
        ],
        [
          "internHours",
          "Work hours per week",
          "positive"
        ],
        [
          "internObjectives",
          "Workplace learning objectives",
          "textarea"
        ],
        [
          "internCompetencies",
          "Target competencies",
          "textarea"
        ]
      ],
      "4": [
        [
          "internAttendance",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "internPerformance",
          "Performance evaluation criteria",
          "textarea"
        ],
        [
          "internReport",
          "Final report required",
          "Yes|No"
        ],
        [
          "internViva",
          "Viva / presentation required",
          "Yes|No"
        ],
        [
          "internEvidence",
          "Portfolio / evidence requirements",
          "textarea"
        ]
      ],
      "5": [
        [
          "internSupervisor",
          "Workplace supervisor role",
          "text"
        ],
        [
          "internCoordinator",
          "Academic coordinator / mentor role",
          "text"
        ],
        [
          "internSchedule",
          "Workplace schedule",
          "textarea"
        ],
        [
          "internSafety",
          "Safety / conduct requirements",
          "textarea"
        ],
        [
          "internApproval",
          "Approval and supervision requirements",
          "textarea"
        ]
      ]
    }
  }
};
const steps=['Template','Course Metadata','Image & Card','Structure','Assessment & Outcomes','Settings & Ownership','Review & Publish'];
const courseTemplates=[
  {
    "value": "Academic & Curriculum",
    "label": "Academic / Semester Course",
    "description": "Curriculum-based academic learning",
    "icon": "academic"
  },
  {
    "value": "Video Course",
    "label": "Self-Paced Course",
    "description": "Independent digital learning",
    "icon": "play"
  },
  {
    "value": "Live Masterclass",
    "label": "Instructor-Led Course",
    "description": "Instructor-driven classroom or virtual learning",
    "icon": "video"
  },
  {
    "value": "Blended Learning",
    "label": "Blended Learning Course",
    "description": "Online, classroom and practical learning",
    "icon": "layers"
  },
  {
    "value": "Microlearning",
    "label": "Microlearning Course",
    "description": "Short focused learning activities",
    "icon": "play"
  },
  {
    "value": "Competency-Based / Skill Training",
    "label": "Competency-Based / Skill Training",
    "description": "Measurable skill mastery",
    "icon": "target"
  },
  {
    "value": "Practical & Laboratory",
    "label": "Practical / Laboratory Training",
    "description": "Hands-on experiments and practical tasks",
    "icon": "lab"
  },
  {
    "value": "Compliance & Mandatory",
    "label": "Compliance & Mandatory Training",
    "description": "Policy and regulatory training",
    "icon": "target"
  },
  {
    "value": "Certification Course",
    "label": "Certification Course",
    "description": "Learning with certification eligibility",
    "icon": "award"
  },
  {
    "value": "Bootcamp & Intensive",
    "label": "Workshop / Bootcamp",
    "description": "Intensive milestone-based training",
    "icon": "target"
  },
  {
    "value": "Awareness & Outreach",
    "label": "Awareness & Community Training",
    "description": "Community education and outreach",
    "icon": "academic"
  },
  {
    "value": "Internship & Apprenticeship",
    "label": "Internship / Apprenticeship",
    "description": "Workplace learning",
    "icon": "briefcase"
  },
  {
    "value": "Custom Template",
    "label": "Blank / Custom Course",
    "description": "Flexible course structure",
    "icon": "file"
  }
];
const revisedTemplates:typeof extendedTemplates={
  "Academic & Curriculum": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Unit",
      "Topic",
      "Subtopic"
    ],
    "fields": {
      "1": [
        [
          "v3_0_1_0",
          "Reference books",
          "textarea"
        ],
        [
          "v3_0_1_1",
          "Additional languages",
          "text"
        ],
        [
          "v3_0_1_2",
          "Target audience",
          "text"
        ],
        [
          "v3_0_1_3",
          "Detailed description",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_0_4_0",
          "Target attainment",
          "percent"
        ],
        [
          "v3_0_4_1",
          "Mapping justification",
          "textarea"
        ]
      ],
      "5": [
        [
          "v3_0_5_0",
          "Academic approval reference",
          "text"
        ]
      ]
    }
  },
  "Video Course": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Lesson",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "v3_1_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_1_1_1",
          "Subject area",
          "text"
        ],
        [
          "v3_1_1_2",
          "Additional languages",
          "text"
        ],
        [
          "v3_1_1_3",
          "Recommended weekly effort (hours)",
          "positive"
        ],
        [
          "v3_1_1_4",
          "Learning benefits",
          "textarea"
        ],
        [
          "v3_1_1_5",
          "Prerequisite knowledge",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_1_4_0",
          "Objective type*",
          "Knowledge|Skill|Application|Understanding"
        ],
        [
          "v3_1_4_1",
          "Expected achievement",
          "textarea"
        ],
        [
          "v3_1_4_2",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_1_5_0",
          "Access duration (days)",
          "positive"
        ],
        [
          "v3_1_5_1",
          "Minimum content completion (%)",
          "percent"
        ],
        [
          "v3_1_5_2",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Live Masterclass": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Session",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "v3_2_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_2_1_1",
          "Subject area",
          "text"
        ],
        [
          "v3_2_1_2",
          "Classroom mode*",
          "Physical classroom|Virtual classroom"
        ],
        [
          "v3_2_1_3",
          "Session count*",
          "positive"
        ],
        [
          "v3_2_1_4",
          "Session duration (minutes)*",
          "positive"
        ],
        [
          "v3_2_1_5",
          "Recommended batch size",
          "positive"
        ],
        [
          "v3_2_1_6",
          "Instructor qualification",
          "textarea"
        ],
        [
          "v3_2_1_7",
          "Required materials",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_2_4_0",
          "Objective type*",
          "Knowledge|Skill|Participation|Application"
        ],
        [
          "v3_2_4_1",
          "Expected participation",
          "textarea"
        ],
        [
          "v3_2_4_2",
          "Evaluation method",
          "Observation|Activity|Assessment|Demonstration"
        ],
        [
          "v3_2_4_3",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_2_5_0",
          "Attendance required*",
          "Yes|No"
        ],
        [
          "v3_2_5_1",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "v3_2_5_2",
          "Mandatory sessions",
          "Yes|No"
        ],
        [
          "v3_2_5_3",
          "Recording availability",
          "Yes|No"
        ],
        [
          "v3_2_5_4",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Blended Learning": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Lesson",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "v3_3_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_3_1_1",
          "Self-paced hours",
          "positive"
        ],
        [
          "v3_3_1_2",
          "Instructor-led hours",
          "positive"
        ],
        [
          "v3_3_1_3",
          "Practical hours",
          "positive"
        ],
        [
          "v3_3_1_4",
          "Recommended batch size",
          "positive"
        ],
        [
          "v3_3_1_5",
          "Required tools",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_3_4_0",
          "Outcome type*",
          "Knowledge|Practical|Skill|Application"
        ],
        [
          "v3_3_4_1",
          "Expected evidence",
          "textarea"
        ],
        [
          "v3_3_4_2",
          "Evaluation method",
          "Assessment|Practical|Observation|Activity"
        ],
        [
          "v3_3_4_3",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_3_5_0",
          "Online completion (%)",
          "percent"
        ],
        [
          "v3_3_5_1",
          "Attendance required",
          "Yes|No"
        ],
        [
          "v3_3_5_2",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "v3_3_5_3",
          "Practical completion required",
          "Yes|No"
        ],
        [
          "v3_3_5_4",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Microlearning": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Micro Lesson",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "v3_4_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_4_1_1",
          "Learning focus*",
          "text"
        ],
        [
          "v3_4_1_2",
          "Target knowledge or skill*",
          "text"
        ],
        [
          "v3_4_1_3",
          "Recommended micro lesson minutes*",
          "positive"
        ],
        [
          "v3_4_1_4",
          "Daily learning minutes",
          "positive"
        ],
        [
          "v3_4_1_5",
          "Expected lesson count",
          "positive"
        ],
        [
          "v3_4_1_6",
          "Learning frequency",
          "Daily|Weekly|On Demand"
        ]
      ],
      "4": [
        [
          "v3_4_4_0",
          "Objective type*",
          "Recall|Understanding|Application|Behaviour"
        ],
        [
          "v3_4_4_1",
          "Expected knowledge gain",
          "textarea"
        ],
        [
          "v3_4_4_2",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_4_5_0",
          "Minimum completion (%)",
          "percent"
        ],
        [
          "v3_4_5_1",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Competency-Based / Skill Training": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Competency",
      "Skill",
      "Task"
    ],
    "fields": {
      "1": [
        [
          "v3_5_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_5_1_1",
          "Skill domain*",
          "text"
        ],
        [
          "v3_5_1_2",
          "Competency area*",
          "text"
        ],
        [
          "v3_5_1_3",
          "Job role",
          "text"
        ],
        [
          "v3_5_1_4",
          "Entry proficiency*",
          "Foundation|Beginner|Intermediate|Advanced|Expert"
        ],
        [
          "v3_5_1_5",
          "Target proficiency*",
          "Foundation|Beginner|Intermediate|Advanced|Expert"
        ],
        [
          "v3_5_1_6",
          "Theory hours",
          "positive"
        ],
        [
          "v3_5_1_7",
          "Practice hours*",
          "positive"
        ],
        [
          "v3_5_1_8",
          "Required tools",
          "textarea"
        ],
        [
          "v3_5_1_9",
          "Expected skill demonstration",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_5_4_0",
          "Competency objective*",
          "textarea"
        ],
        [
          "v3_5_4_1",
          "Skill objective*",
          "textarea"
        ],
        [
          "v3_5_4_2",
          "Performance indicator*",
          "textarea"
        ],
        [
          "v3_5_4_3",
          "Evidence type",
          "Practical Output|Assessment|Observation|Portfolio"
        ],
        [
          "v3_5_4_4",
          "Target proficiency*",
          "Foundation|Beginner|Intermediate|Advanced|Expert"
        ],
        [
          "v3_5_4_5",
          "Evaluation method",
          "Demonstration|Practical|Assessment|Observation"
        ]
      ],
      "5": [
        [
          "v3_5_5_0",
          "Mastery threshold (%)*",
          "percent"
        ],
        [
          "v3_5_5_1",
          "Mandatory tasks",
          "Yes|No"
        ],
        [
          "v3_5_5_2",
          "Evidence required",
          "Yes|No"
        ],
        [
          "v3_5_5_3",
          "Manual verification required",
          "Yes|No"
        ],
        [
          "v3_5_5_4",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Practical & Laboratory": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Experiment",
      "Procedure",
      "Task"
    ],
    "fields": {
      "1": [
        [
          "v3_6_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_6_1_1",
          "Practical domain*",
          "Computing|Engineering|Science|Healthcare|Other"
        ],
        [
          "v3_6_1_2",
          "Expected experiment count",
          "positive"
        ],
        [
          "v3_6_1_3",
          "Prerequisite knowledge",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_6_4_0",
          "Outcome type*",
          "Experimental|Technical|Safety|Analytical"
        ],
        [
          "v3_6_4_1",
          "Expected experimental result",
          "textarea"
        ],
        [
          "v3_6_4_2",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_6_5_0",
          "Safety acknowledgement required",
          "Yes|No"
        ],
        [
          "v3_6_5_1",
          "Lab record required",
          "Yes|No"
        ],
        [
          "v3_6_5_2",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Compliance & Mandatory": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Policy",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "v3_7_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_7_1_1",
          "Compliance category*",
          "Data Privacy|Safety|Ethics|HR|Regulatory|Other"
        ],
        [
          "v3_7_1_2",
          "Policy name*",
          "text"
        ],
        [
          "v3_7_1_3",
          "Policy reference",
          "text"
        ],
        [
          "v3_7_1_4",
          "Policy version",
          "text"
        ],
        [
          "v3_7_1_5",
          "Regulatory authority",
          "text"
        ],
        [
          "v3_7_1_6",
          "Applicable regulation",
          "text"
        ],
        [
          "v3_7_1_7",
          "Training classification*",
          "Mandatory|Recommended"
        ],
        [
          "v3_7_1_8",
          "Policy effective date",
          "date"
        ],
        [
          "v3_7_1_9",
          "Renewal required",
          "Yes|No"
        ],
        [
          "v3_7_1_10",
          "Renewal frequency",
          "Monthly|Quarterly|Half-Yearly|Annual|Custom"
        ],
        [
          "v3_7_1_11",
          "Custom renewal days",
          "positive"
        ]
      ],
      "4": [
        [
          "v3_7_4_0",
          "Objective type*",
          "Awareness|Understanding|Behaviour|Regulatory"
        ],
        [
          "v3_7_4_1",
          "Expected behaviour",
          "textarea"
        ],
        [
          "v3_7_4_2",
          "Evaluation method",
          "Acknowledgement|Assessment|Scenario"
        ],
        [
          "v3_7_4_3",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_7_5_0",
          "Acknowledgement required",
          "Yes|No"
        ],
        [
          "v3_7_5_1",
          "Acknowledgement statement",
          "textarea"
        ],
        [
          "v3_7_5_2",
          "Minimum passing score (%)",
          "percent"
        ],
        [
          "v3_7_5_3",
          "Mandatory evaluation",
          "Yes|No"
        ]
      ]
    }
  },
  "Certification Course": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Module",
      "Lesson",
      "Evaluation"
    ],
    "fields": {
      "1": [
        [
          "v3_8_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_8_1_1",
          "Certification name*",
          "text"
        ],
        [
          "v3_8_1_2",
          "Certification category*",
          "Academic|Professional|Technical|Skill|Internal"
        ],
        [
          "v3_8_1_3",
          "Certification level*",
          "Foundation|Associate|Professional|Advanced|Expert"
        ],
        [
          "v3_8_1_4",
          "Issuing organization*",
          "text"
        ],
        [
          "v3_8_1_5",
          "Accreditation reference",
          "text"
        ],
        [
          "v3_8_1_6",
          "Eligibility requirements",
          "textarea"
        ],
        [
          "v3_8_1_7",
          "Required experience",
          "textarea"
        ],
        [
          "v3_8_1_8",
          "Certificate validity",
          "Lifetime|Fixed duration"
        ],
        [
          "v3_8_1_9",
          "Validity months",
          "positive"
        ],
        [
          "v3_8_1_10",
          "Renewal required",
          "Yes|No"
        ]
      ],
      "4": [
        [
          "v3_8_4_0",
          "Certification objective*",
          "textarea"
        ],
        [
          "v3_8_4_1",
          "Outcome type*",
          "Knowledge|Skill|Practical|Professional"
        ],
        [
          "v3_8_4_2",
          "Certification standard reference",
          "text"
        ],
        [
          "v3_8_4_3",
          "Evidence requirement",
          "textarea"
        ],
        [
          "v3_8_4_4",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_8_5_0",
          "Minimum completion (%)*",
          "percent"
        ],
        [
          "v3_8_5_1",
          "Minimum passing score (%)*",
          "percent"
        ],
        [
          "v3_8_5_2",
          "Final evaluation required",
          "Yes|No"
        ],
        [
          "v3_8_5_3",
          "Attendance required",
          "Yes|No"
        ],
        [
          "v3_8_5_4",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "v3_8_5_5",
          "Practical completion required",
          "Yes|No"
        ],
        [
          "v3_8_5_6",
          "Approval required",
          "Yes|No"
        ]
      ]
    }
  },
  "Bootcamp & Intensive": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Week",
      "Session",
      "Task"
    ],
    "fields": {
      "1": [
        [
          "v3_9_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_9_1_1",
          "Programme type*",
          "Workshop|Bootcamp"
        ],
        [
          "v3_9_1_2",
          "Focus area*",
          "text"
        ],
        [
          "v3_9_1_3",
          "Recommended daily hours",
          "positive"
        ],
        [
          "v3_9_1_4",
          "Recommended batch size",
          "positive"
        ],
        [
          "v3_9_1_5",
          "Required tools",
          "textarea"
        ],
        [
          "v3_9_1_6",
          "Expected final deliverable",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_9_4_0",
          "Objective type*",
          "Knowledge|Skill|Practical|Project"
        ],
        [
          "v3_9_4_1",
          "Expected skill",
          "text"
        ],
        [
          "v3_9_4_2",
          "Expected deliverable",
          "textarea"
        ],
        [
          "v3_9_4_3",
          "Evaluation method",
          "Practical|Demonstration|Project|Assessment"
        ],
        [
          "v3_9_4_4",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_9_5_0",
          "Attendance required",
          "Yes|No"
        ],
        [
          "v3_9_5_1",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "v3_9_5_2",
          "Mandatory milestones",
          "Yes|No"
        ],
        [
          "v3_9_5_3",
          "Final deliverable required",
          "Yes|No"
        ],
        [
          "v3_9_5_4",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Awareness & Outreach": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Theme",
      "Session",
      "Activity"
    ],
    "fields": {
      "1": [
        [
          "v3_10_1_0",
          "Target community*",
          "text"
        ],
        [
          "v3_10_1_1",
          "Awareness category*",
          "Health|Education|Environment|Digital Literacy|Social|Other"
        ],
        [
          "v3_10_1_2",
          "Awareness theme*",
          "text"
        ],
        [
          "v3_10_1_3",
          "Campaign name",
          "text"
        ],
        [
          "v3_10_1_4",
          "Partner organization",
          "text"
        ],
        [
          "v3_10_1_5",
          "Beneficiary group*",
          "Students|Employees|Public|Community|Other"
        ],
        [
          "v3_10_1_6",
          "Geographic coverage",
          "Local|District|State|National|International"
        ],
        [
          "v3_10_1_7",
          "Location description",
          "text"
        ],
        [
          "v3_10_1_8",
          "Additional languages",
          "text"
        ],
        [
          "v3_10_1_9",
          "Accessibility requirements",
          "textarea"
        ],
        [
          "v3_10_1_10",
          "Awareness objective*",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_10_4_0",
          "Objective type*",
          "Awareness|Knowledge|Behaviour|Participation"
        ],
        [
          "v3_10_4_1",
          "Expected awareness gain",
          "textarea"
        ],
        [
          "v3_10_4_2",
          "Expected behavioural change",
          "textarea"
        ],
        [
          "v3_10_4_3",
          "Evidence method",
          "Survey|Observation|Participation"
        ],
        [
          "v3_10_4_4",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_10_5_0",
          "Participation criteria",
          "textarea"
        ],
        [
          "v3_10_5_1",
          "Acknowledgement required",
          "Yes|No"
        ],
        [
          "v3_10_5_2",
          "Minimum completion (%)",
          "percent"
        ],
        [
          "v3_10_5_3",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Internship & Apprenticeship": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Phase",
      "Week",
      "Task"
    ],
    "fields": {
      "1": [
        [
          "v3_11_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_11_1_1",
          "Training type*",
          "Internship|Apprenticeship"
        ],
        [
          "v3_11_1_2",
          "Industry domain*",
          "text"
        ],
        [
          "v3_11_1_3",
          "Job role*",
          "text"
        ],
        [
          "v3_11_1_4",
          "Host organization",
          "text"
        ],
        [
          "v3_11_1_5",
          "Work mode*",
          "On-Site|Remote|Hybrid"
        ],
        [
          "v3_11_1_6",
          "Weekly work hours*",
          "positive"
        ],
        [
          "v3_11_1_7",
          "Mentor qualification",
          "textarea"
        ],
        [
          "v3_11_1_8",
          "Required tools",
          "textarea"
        ],
        [
          "v3_11_1_9",
          "Expected deliverables",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_11_4_0",
          "Outcome type*",
          "Technical|Professional|Communication|Behavioural"
        ],
        [
          "v3_11_4_1",
          "Expected proficiency",
          "Beginner|Intermediate|Advanced"
        ],
        [
          "v3_11_4_2",
          "Performance indicator",
          "textarea"
        ],
        [
          "v3_11_4_3",
          "Evidence type",
          "Work Output|Logbook|Report|Portfolio|Observation"
        ],
        [
          "v3_11_4_4",
          "Evaluation method",
          "Mentor Review|Demonstration|Assessment"
        ],
        [
          "v3_11_4_5",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_11_5_0",
          "Logbook required",
          "Yes|No"
        ],
        [
          "v3_11_5_1",
          "Reporting frequency",
          "Daily|Weekly|Monthly"
        ],
        [
          "v3_11_5_2",
          "Final report required",
          "Yes|No"
        ],
        [
          "v3_11_5_3",
          "Mentor evaluation required",
          "Yes|No"
        ],
        [
          "v3_11_5_4",
          "Completion approval",
          "Mentor|Coordinator|Both"
        ],
        [
          "v3_11_5_5",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  },
  "Custom Template": {
    "steps": [
      "Template",
      "Course Details",
      "Image & Card",
      "Structure & Content",
      "Outcome Mapping",
      "Settings & Ownership",
      "Review & Publish"
    ],
    "names": [
      "Chapter",
      "Lesson",
      "Topic"
    ],
    "fields": {
      "1": [
        [
          "v3_12_1_0",
          "Target audience*",
          "text"
        ],
        [
          "v3_12_1_1",
          "Custom category",
          "text"
        ],
        [
          "v3_12_1_2",
          "Additional languages",
          "text"
        ],
        [
          "v3_12_1_3",
          "Required resources",
          "textarea"
        ],
        [
          "v3_12_1_4",
          "Learning benefits",
          "textarea"
        ]
      ],
      "4": [
        [
          "v3_12_4_0",
          "Enable outcome mapping",
          "Yes|No"
        ],
        [
          "v3_12_4_1",
          "Outcome label",
          "text"
        ],
        [
          "v3_12_4_2",
          "Objective type",
          "Knowledge|Skill|Behaviour|Practical|Custom"
        ],
        [
          "v3_12_4_3",
          "Expected achievement",
          "textarea"
        ],
        [
          "v3_12_4_4",
          "Target achievement",
          "percent"
        ]
      ],
      "5": [
        [
          "v3_12_5_0",
          "Attendance required",
          "Yes|No"
        ],
        [
          "v3_12_5_1",
          "Minimum attendance (%)",
          "percent"
        ],
        [
          "v3_12_5_2",
          "Evaluation required",
          "Yes|No"
        ],
        [
          "v3_12_5_3",
          "Minimum completion (%)",
          "percent"
        ],
        [
          "v3_12_5_4",
          "Passing score (%)",
          "percent"
        ]
      ]
    }
  }
};
const revisedNodeFields:Record<string,TemplateField[][]>={
  "Academic & Curriculum": [
    [
      [
        "v3_0_node0_0",
        "Teaching hours",
        "positive"
      ],
      [
        "v3_0_node0_1",
        "Syllabus reference",
        "text"
      ]
    ],
    [
      [
        "v3_0_node1_0",
        "Description",
        "textarea"
      ],
      [
        "v3_0_node1_1",
        "Estimated minutes",
        "positive"
      ]
    ],
    []
  ],
  "Video Course": [
    [
      [
        "v3_1_node0_0",
        "Description",
        "textarea"
      ],
      [
        "v3_1_node0_1",
        "Estimated minutes",
        "positive"
      ]
    ],
    [
      [
        "v3_1_node1_0",
        "Learning objective",
        "textarea"
      ],
      [
        "v3_1_node1_1",
        "Estimated minutes",
        "positive"
      ]
    ],
    []
  ],
  "Live Masterclass": [
    [
      [
        "v3_2_node0_0",
        "Description",
        "textarea"
      ],
      [
        "v3_2_node0_1",
        "Learning objective",
        "textarea"
      ]
    ],
    [
      [
        "v3_2_node1_0",
        "Session objective*",
        "textarea"
      ],
      [
        "v3_2_node1_1",
        "Duration (minutes)*",
        "positive"
      ],
      [
        "v3_2_node1_2",
        "Delivery mode",
        "Classroom|Virtual"
      ]
    ],
    [
      [
        "v3_2_node2_0",
        "Activity instructions",
        "textarea"
      ]
    ]
  ],
  "Blended Learning": [
    [
      [
        "v3_3_node0_0",
        "Description",
        "textarea"
      ]
    ],
    [
      [
        "v3_3_node1_0",
        "Learning objective",
        "textarea"
      ],
      [
        "v3_3_node1_1",
        "Duration (minutes)",
        "positive"
      ]
    ],
    [
      [
        "v3_3_node2_0",
        "Delivery component*",
        "Self-paced|Classroom|Virtual|Practical"
      ],
      [
        "v3_3_node2_1",
        "Instructions",
        "textarea"
      ]
    ]
  ],
  "Microlearning": [
    [
      [
        "v3_4_node0_0",
        "Learning focus",
        "textarea"
      ]
    ],
    [
      [
        "v3_4_node1_0",
        "Single learning objective*",
        "textarea"
      ],
      [
        "v3_4_node1_1",
        "Duration (minutes)*",
        "positive"
      ]
    ],
    []
  ],
  "Competency-Based / Skill Training": [
    [
      [
        "v3_5_node0_0",
        "Target proficiency*",
        "Foundation|Beginner|Intermediate|Advanced|Expert"
      ]
    ],
    [
      [
        "v3_5_node1_0",
        "Expected performance",
        "textarea"
      ],
      [
        "v3_5_node1_1",
        "Practice minutes",
        "positive"
      ]
    ],
    [
      [
        "v3_5_node2_0",
        "Expected output*",
        "textarea"
      ],
      [
        "v3_5_node2_1",
        "Evidence requirement",
        "textarea"
      ]
    ]
  ],
  "Practical & Laboratory": [
    [],
    [
      [
        "v3_6_node1_0",
        "Required materials",
        "textarea"
      ],
      [
        "v3_6_node1_1",
        "Expected result",
        "textarea"
      ]
    ],
    [
      [
        "v3_6_node2_0",
        "Expected output",
        "textarea"
      ],
      [
        "v3_6_node2_1",
        "Evidence requirement",
        "textarea"
      ]
    ]
  ],
  "Compliance & Mandatory": [
    [
      [
        "v3_7_node0_0",
        "Compliance area",
        "text"
      ]
    ],
    [
      [
        "v3_7_node1_0",
        "Policy reference",
        "text"
      ],
      [
        "v3_7_node1_1",
        "Policy version",
        "text"
      ]
    ],
    [
      [
        "v3_7_node2_0",
        "Acknowledgement required",
        "Yes|No"
      ]
    ]
  ],
  "Certification Course": [
    [
      [
        "v3_8_node0_0",
        "Certification objective",
        "textarea"
      ]
    ],
    [
      [
        "v3_8_node1_0",
        "Learning objective",
        "textarea"
      ]
    ],
    [
      [
        "v3_8_node2_0",
        "Item type*",
        "Learning Content|Practice|Evaluation"
      ]
    ]
  ],
  "Bootcamp & Intensive": [
    [
      [
        "v3_9_node0_0",
        "Milestone",
        "text"
      ]
    ],
    [
      [
        "v3_9_node1_0",
        "Session objective",
        "textarea"
      ],
      [
        "v3_9_node1_1",
        "Duration (minutes)",
        "positive"
      ]
    ],
    [
      [
        "v3_9_node2_0",
        "Expected deliverable",
        "textarea"
      ]
    ]
  ],
  "Awareness & Outreach": [
    [
      [
        "v3_10_node0_0",
        "Awareness objective",
        "textarea"
      ]
    ],
    [
      [
        "v3_10_node1_0",
        "Language",
        "text"
      ],
      [
        "v3_10_node1_1",
        "Delivery mode",
        "Online|Physical|Blended"
      ]
    ],
    [
      [
        "v3_10_node2_0",
        "Engagement objective",
        "textarea"
      ]
    ]
  ],
  "Internship & Apprenticeship": [
    [
      [
        "v3_11_node0_0",
        "Phase objective",
        "textarea"
      ],
      [
        "v3_11_node0_1",
        "Milestone",
        "text"
      ]
    ],
    [
      [
        "v3_11_node1_0",
        "Expected work hours",
        "positive"
      ],
      [
        "v3_11_node1_1",
        "Weekly objective",
        "textarea"
      ]
    ],
    [
      [
        "v3_11_node2_0",
        "Expected deliverable",
        "textarea"
      ],
      [
        "v3_11_node2_1",
        "Evidence requirement",
        "textarea"
      ]
    ]
  ],
  "Custom Template": [
    [
      [
        "v3_12_node0_0",
        "Description",
        "textarea"
      ]
    ],
    [
      [
        "v3_12_node1_0",
        "Objective",
        "textarea"
      ],
      [
        "v3_12_node1_1",
        "Description",
        "textarea"
      ]
    ],
    []
  ]
};
const unifiedTemplateNames:Record<string,string[]>={"Custom Template": ["Chapter", "Lesson", "Topic"], "Academic & Curriculum": ["Unit", "Topic", "Subtopic"], "Bootcamp & Intensive": ["Week", "Session", "Task"], "Onboarding & Orientation": ["Day", "Module", "Activity"], "Compliance & Mandatory": ["Module", "Policy", "Topic"], "Awareness & Outreach": ["Theme", "Session", "Activity"], "Microlearning": ["Module", "Lesson", "Topic"], "Internship & Apprenticeship": ["Phase", "Week", "Task"]};
const creationTools=[
 {value:'AI Generated',label:'Generate with AI',icon:'sparkles'},
 {value:'External Import',label:'Import Course',icon:'import'},
 {value:'Document Upload',label:'PDF / PPT / DOC Upload',icon:'file'},
];
function TemplateIcon({name}:{name:string}){const paths:Record<string,string>={file:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h8',academic:'M2 9l10-5 10 5-10 5zM6 11v6l6 3 6-3v-6M22 9v7',video:'M3 5h12v14H3zM15 10l6-4v12l-6-4',play:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M10 7l7 5-7 5z',target:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 11v2',lab:'M9 3h6M10 3v7L4 20h16l-6-10V3M7 15h10',research:'M3 6h7l2 3h9v12H3zM7 13h10M7 17h7',briefcase:'M3 7h18v14H3zM8 7V3h8v4M3 12h18M10 12v3h4v-3',award:'M12 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12M8 13l-2 9 6-3 6 3-2-9',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',sparkles:'M12 2l2 7 7 3-7 2-2 8-2-8-7-2 7-3z',import:'M4 15v6h16v-6M12 3v13M7 11l5 5 5-5',sheet:'M4 3h16v18H4zM4 9h16M4 15h16M10 3v18',copy:'M8 8h13v13H8zM16 8V3H3v13h5'};return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]||paths.file}/></svg>}
function HierarchyAdd({child,onAdd}:{child?:string;onAdd?:()=>void}){const [open,O]=useState(false);const [items,I]=useState<string[]>([]);const ref=useRef<HTMLDivElement>(null);useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);return <div className={s.hierarchyAddArea}><div ref={ref} className={s.hierarchyAddMenu} onKeyDown={e=>{if(e.key==='Escape')O(false)}}><button type="button" className={s.hierarchyAddTrigger} aria-expanded={open} onClick={()=>O(!open)}>＋ Add <span className={s.chevron} data-open={open}/></button>{open&&<div className={s.menu}>{child&&<button type="button" onClick={()=>{O(false);onAdd?.()}}>Add {child}</button>}{['Assessment','Discussion Forum'].map(v=><button type="button" key={v} onClick={()=>{I(old=>[...old,v]);O(false)}}>Add {v}</button>)}</div>}</div>{items.map((v,i)=><div className={s.hierarchyActivity} key={i}><span>{v} <small> · UI preview</small></span><button type="button" aria-label={'Remove '+v} onClick={()=>I(old=>old.filter((_,j)=>j!==i))}>×</button></div>)}</div>}
function Drop({value,options,onChange}:{value:string;options:{value:string;label:string}[];onChange:(v:string)=>void}){const [open,O]=useState(false);const ref=useRef<HTMLDivElement>(null);useEffect(()=>{const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[]);return <div className={s.drop} ref={ref} onKeyDown={e=>{if(e.key==='Escape')O(false)}}><button type="button" className={s.trigger} aria-expanded={open} onClick={()=>O(!open)}><span className={s.triggerText}>{options.find(x=>x.value===value)?.label||'Select'}</span><span className={s.chevron} data-open={open}/></button>{open&&<div className={s.menu}>{options.filter(o=>o.value!==""&&o.label.trim()!=="").map(o=><button type="button" key={o.value} aria-pressed={o.value===value} onClick={()=>{onChange(o.value);O(false)}}>{o.label}</button>)}{value!==""&&options.some(o=>o.value==="")&&<button type="button" onClick={()=>{onChange("");O(false)}}>Clear selection</button>}</div>}</div>}
// Step 5 mapping dropdown: portal prevents clipping inside the horizontal table.
function MappingLevel({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){
 const trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null);
 const [position,P]=useState<{left:number;top:number;width:number}|null>(null);
 const close=()=>P(null);
 useEffect(()=>{if(!position)return;const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!menu.current?.contains(e.target as Node))P(null)};const scroll=(e:Event)=>{if(!menu.current?.contains(e.target as Node))P(null)};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){P(null);trigger.current?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('scroll',scroll,true);window.addEventListener('resize',close);document.addEventListener('keydown',escape);menu.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',close);document.removeEventListener('keydown',escape)}},[position]);
 return <><button ref={trigger} type="button" className={s.mappingLevel} aria-label={`${label}: ${value}`} aria-expanded={!!position} onClick={()=>{if(position){close();return}const r=trigger.current?.getBoundingClientRect();if(!r)return;const width= Math.max(76,r.width);P({left:Math.max(8,Math.min(r.left,window.innerWidth-width-8)),top:Math.max(8,r.bottom+6+148<=window.innerHeight?r.bottom+6:r.top-154),width})}}><span>{value}</span><span className={s.chevron} data-open={!!position}/></button>{position&&createPortal(<div ref={menu} className={s.mappingLevelMenu} style={position} role="group" aria-label={label} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node)&&e.relatedTarget!==trigger.current)close()}}>{['0','1','2','3'].map(v=><button type="button" key={v} aria-pressed={v===value} onClick={()=>{onChange(v);close();trigger.current?.focus({preventScroll:true})}}>{v}</button>)}</div>,document.body)}</>;
}
const hierarchyPresets:Record<string,string[]>={
 Standard:['Chapter','Lesson','Topic'],Academic:['Unit','Topic','Subtopic'],Modular:['Module','Lesson','Topic'],Detailed:['Module','Chapter','Lesson','Topic'],
 'Day-wise':['Day','Session','Topic'],'Week-wise':['Week','Day','Session','Topic'],'Month-wise':['Month','Week','Topic'],'Semester-wise':['Semester','Module','Chapter','Topic'],'Year-wise':['Year','Term','Module','Topic'],
 Corporate:['Module','Session','Activity'],'Skill-based':['Skill','Lesson','Practice'],'Project-based':['Phase','Milestone','Deliverable'],Laboratory:['Module','Experiment','Task'],Community:['Theme','Session','Activity'],Workplace:['Phase','Week','Task','Evidence'],
 Bootcamp:['Week','Session','Task'],Medical:['System','Topic','Clinical Activity'],Simple:['Module','Activity'],Direct:['Content'],Custom:['Chapter','Lesson','Topic']
};
const hierarchyLabels:Record<string,string>={Academic:'Unit-based',Detailed:'Academic (4 levels)',Corporate:'Session-based',Simple:'Simple structure',Direct:'Direct content',Custom:'Custom hierarchy'};
function defaultTemplateNames(template:string){return template==='Practical & Laboratory'?['Experiment','Procedure','Task']:extendedTemplates[template]?.names||['Chapter','Lesson','Topic'];}
function hierarchyFormat(fields:Draft['fields']){
 if(fields.structureModeVersion!=='2'&&(fields.template==='Practical & Laboratory'||extendedTemplates[fields.template]&&!unifiedTemplateNames[fields.template]))return 'Custom';
 const preset=fields.structureModeVersion==='2'?fields.structurePreset||fields.structureFormat:fields.structureFormat;
 return hierarchyPresets[preset]?preset:'Standard';
}
function hierarchyNames(fields:Draft['fields']):string[]{
 const template=fields.template||'Blank Course';
 if(fields.structureModeVersion!=='2'){
   if(template==='Practical & Laboratory')return defaultTemplateNames(template);
   if(extendedTemplates[template]&&!unifiedTemplateNames[template])return defaultTemplateNames(template);
 }
 const format=hierarchyFormat(fields);
 if(format==='Custom'){
   const fallback=fields.structureModeVersion==='2'?defaultTemplateNames(template):(unifiedTemplateNames[template]||defaultTemplateNames(template));
   const count=Math.max(1,Math.min(4,Math.trunc(Number(fields.structureCustomDepth)||3)));
   return Array.from({length:count},(_,i)=>fields['structureLevel'+(i+1)]?.trim()||fallback[i]||['Chapter','Lesson','Topic','Content'][i]);
 }
 if(format==='Detailed')return ['Module','Chapter',fields.structureDetailedLevel3||'Lesson','Topic'];
 return hierarchyPresets[format];
}
function hierarchyFields(fields:Draft['fields'],names:string[],format='Custom'):Draft['fields']{
 const legacy=['Standard','Academic','Modular','Corporate','Bootcamp','Medical','Simple','Direct','Custom','Detailed'];
 const storedFormat=names.length===4?'Detailed':names.length===2?'Simple':names.length===1?'Direct':legacy.includes(format)?format:'Custom';
 return {...fields,structureModeVersion:'2',structurePreset:format,structureFormat:storedFormat,structureDetailedLevel3:names.length===4?names[2]:'',structureCustomDepth:String(names.length),structureLevel1:names[0]||'',structureLevel2:names[1]||'',structureLevel3:names[2]||'',structureLevel4:names[3]||''};
}

const plural=(v:string)=>v.endsWith('y')?v.slice(0,-1)+'ies':v+'s';
function StructureIcon({name}:{name:string}){const paths:Record<string,string>={text:'M4 5h16M12 5v15M8 20h8M4 5v3M20 5v3',video:'M3 5h12v14H3zM15 10l6-4v12l-6-4',file:'M5 3h9l5 5v13H5zM14 3v6h5M8 13h8M8 17h8',package:'M3 7l9-4 9 4v13H3zM3 7l9 5 9-5M12 12v8',check:'M7 5H4v16h16V5h-3M8 3h8v5H8zM8 14l3 3 5-6',chart:'M3 21V12h5v9M10 21V3h5v18M17 21V8h4v13',calendar:'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18M8 16l3 3 5-5',cube:'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',library:'M3 4h5v16H3zM10 4h5v16h-5zM17 5l4-1 3 15-4 1z',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',close:'M4 4h16v16H4zM8 8l8 8M16 8l-8 8',open:'M3 12s4-7 9-7 9 7 9 7-4 7-9 7-9-7-9-7zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6'};return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]||paths.file}/></svg>}
function CompactLearningContent({topic,category,children,onPreview,onRemove,busy}:{topic:Topic;category:string;children:ReactNode;onPreview:()=>void;onRemove:()=>void;busy:boolean}){
 const [open,setOpen]=useState(false);
 const name=topic.file||readDocument(topic.document)?.pdfName||readDocument(topic.document)?.title||topic.source||topic.config||'Configuration required';
 const icon=/video|youtube|vimeo/i.test(topic.type)?'video':category==='Learning Packages'||category==='Immersive'?'cube':category==='Interactive'?'package':category==='LMS Modules'?'check':/text|markdown/i.test(topic.type)?'text':'file';
 return <div className={s.compactLearning}>
 {topic.type?<div className={s.resourceCard}><span className={s.resourceIcon} data-group={category} data-format={topic.type}><StructureIcon name={icon}/></span><div className={s.resourceIdentity}><strong>{topic.type}</strong><small title={name}>{name}</small></div><div className={s.resourceActions}><button type="button" title="Preview content" aria-label="Preview content" disabled={busy} onClick={onPreview}><StructureIcon name="open"/></button><button type="button" title="Edit content" aria-label="Edit content" disabled={busy} onClick={()=>setOpen(true)}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16v4h4L20 8l-4-4zM13 7l4 4"/></svg></button><button type="button" title="Remove content" aria-label="Remove content" disabled={busy} onClick={onRemove}><StructureIcon name="trash"/></button></div></div>:<button type="button" className={s.resourceAdd} onClick={()=>setOpen(true)}>＋ Add Learning Content</button>}
 {open&&<div className={s.resourceOverlay}><section className={s.resourceDialog} role="dialog" aria-modal="true" aria-label="Configure Learning Content"><header className={s.resourceHeader}><div><h2>{topic.type?'Configure Learning Content':'Add Learning Content'}</h2><small>{topic.title||'Learning content'}</small></div><button type="button" aria-label="Close configuration" disabled={busy} onClick={()=>setOpen(false)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header><div className={s.resourceFields}>{children}</div><footer className={s.resourceFooter}><small>Changes are applied to the current course draft.</small><button type="button" disabled={busy} onClick={()=>setOpen(false)}>Done</button></footer></section></div>}
 </div>
}
function ContentFormatPicker({category,value,onSelect,libraryOptions,onLibrary}:{category:string;value:string;onSelect:(group:string,value:string)=>void;libraryOptions:{value:string;label:string}[];onLibrary:(v:string)=>Promise<void>}){
 const [open,O]=useState(!value),[tab,T]=useState('All'),[query,Q]=useState(''),[info,I]=useState('');
 useEffect(()=>{if(!open)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')O(false)};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close)},[open]);
 const entries=Object.entries(groups).filter(([g])=>g!=='Content Library'&&(tab==='All'||g===tab)).flatMap(([g,items])=>items.filter(v=>v.toLowerCase().includes(query.trim().toLowerCase())).map(v=>({g,v})));
 const icon=(g:string,v:string)=>{const paths:Record<string,string>={'Create with Text Editor':'M4 3h12v18H4zM7 7h6M7 11h4M12 17l7-7 3 3-7 7-4 1z','Plain Text':'M4 5h16M12 5v14M8 19h8','Markdown':'M3 5h18v14H3zM6 15V9l3 3 3-3v6M17 9v6m-2-2 2 2 2-2','Data Tables':'M3 4h18v16H3zM3 9h18M3 14h18M9 4v16M15 4v16','Hyperlinks':'M10 13l4-4M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M13 17a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2','Dynamic Maps':'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16','Product Cards':'M3 4h18v16H3zM6 7h5v6H6zM14 8h4M14 12h4M6 16h12','Rich HTML5':'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16','Interactive HTML5':'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16','H5P':'M3 5h18v14H3zM6 9v6M10 9v6M6 12h4M14 9h4v3h-4v3','Image':'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M16 8h.01','Audio / Podcast':'M9 18V5l11-2v13M9 18a3 2 0 1 1-6 0 3 2 0 0 1 6 0M20 16a3 2 0 1 1-6 0 3 2 0 0 1 6 0','External Website':'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M2 12h20M12 2c-6 5-6 15 0 20M12 2c6 5 6 15 0 20','Digital Textbook':'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-4-2-7-1-10 1zM12 5v15','PowerPoint':'M3 3h18v14H3zM12 17v4M8 21h8M7 7h5v5H7zM15 7h3M15 11h3','Excel Spreadsheet':'M3 3h18v18H3zM3 8h18M3 13h18M9 3v18M15 3v18','PDF Document':'M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h8','Word Document':'M5 2h9l5 5v15H5zM14 2v6h5M7 12l2 5 3-4 3 4 2-5'};const path=paths[v];return path?<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>:<StructureIcon name={/video|youtube|vimeo|zoom|meet/i.test(v)?'video':g==='Learning Packages'||g==='Immersive'?'cube':g==='LMS Modules'?'check':g==='Content Library'?'library':/text|markdown/i.test(v)?'text':/table|excel/i.test(v)?'chart':g==='Interactive'?'package':'file'}/>};
 return <div className={s.formatPicker}><label>Content format *</label><button type="button" className={s.formatTrigger} onClick={()=>{T('All');Q('');I('');O(!open)}}>{value||'+ Add Learning Content'}</button>{open&&<section className={`${s.formatDialog} ${s.inlineFormatDialog}`} aria-label="Choose learning content"><div className={s.formatSearch}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input autoFocus aria-label="Search content formats" placeholder="Search" value={query} onChange={e=>Q(e.target.value)}/></div><nav className={s.formatTabs} aria-label="Content categories">{['All','Content Library',...Object.keys(groups).filter(g=>g!=='Content Library')].map(g=><button type="button" key={g} aria-pressed={tab===g} onClick={()=>{T(g);I('')}}>{g==='Content Library'?'Choose from Content Library':g}</button>)}</nav>{tab==='Content Library'?<div className={s.libraryChoices}>{libraryOptions.filter(r=>r.value&&r.label.toLowerCase().includes(query.trim().toLowerCase())).map(r=><button type="button" key={r.value} onClick={async()=>{await onLibrary(r.value);O(false)}}><StructureIcon name="library"/>{r.label}</button>)}{!libraryOptions.some(r=>r.value&&r.label.toLowerCase().includes(query.trim().toLowerCase()))&&<p>No matching published resources.</p>}</div>:<div className={s.formatCards}>{entries.map(({g,v})=><div className={s.formatCard} key={g+v} data-selected={value===v}><button type="button" className={s.formatChoice} onClick={()=>{onSelect(g,v);O(false)}}><span className={s.formatIcon} data-group={g} data-format={v}>{icon(g,v)}</span><span>{v}</span></button><button type="button" className={s.formatInfo} aria-label={'Information about '+v} aria-expanded={info===v} onClick={()=>I(info===v?'':v)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/></svg></button></div>)}{!entries.length&&<p>No matching content formats.</p>}</div>}{info&&<p className={s.formatHelp}>{info} — {entries.find(x=>x.v===info)?.g||'Learning content'}. Select the card to configure this format.</p>}<footer className={s.formatFooter}>Click a content format to add it to your topic.</footer></section>}</div>
}
function ReleaseCalendar({value,onChange}:{value:string;onChange:(v:string)=>void}){
 const ref=useRef<HTMLDivElement>(null);const trigger=useRef<HTMLButtonElement>(null);const [open,O]=useState(false);const [month,M]=useState(()=>new Date());
 const dateKey=(d:Date)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))O(false)};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){O(false);trigger.current?.focus()}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[open]);
 const year=month.getFullYear(),m=month.getMonth(),offset=new Date(year,m,1).getDay(),count=new Date(year,m+1,0).getDate();
 const choose=(v:string)=>{onChange(v);O(false);trigger.current?.focus()};
 return <div ref={ref} className={s.releaseCalendar}><button ref={trigger} type="button" className={s.trigger} aria-label="Catalogue release date" aria-expanded={open} onClick={()=>{if(!open){const d=value?new Date(value+'T00:00:00'):new Date();M(Number.isNaN(d.getTime())?new Date():d)}O(!open)}}><span>{value?value.split('-').reverse().join('/'):'Select date'}</span><StructureIcon name="calendar"/></button>{open&&<div className={s.releasePopup} role="group" aria-label="Choose catalogue release date"><div className={s.releaseHeader}><button type="button" aria-label="Previous month" onClick={()=>M(new Date(year,m-1,1))}>‹</button><strong aria-live="polite">{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</strong><button type="button" aria-label="Next month" onClick={()=>M(new Date(year,m+1,1))}>›</button></div><div className={s.releaseDays}>{['Su','Mo','Tu','We','Th','Fr','Sa'].map(d=><span key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:count},(_,i)=>{const k=dateKey(new Date(year,m,i+1));return <button type="button" key={k} aria-label={k} aria-pressed={value===k} onClick={()=>choose(k)}>{i+1}</button>})}</div><div className={s.releaseHeader}><button type="button" onClick={()=>choose('')}>Clear</button><button type="button" onClick={()=>choose(dateKey(new Date()))}>Today</button></div></div>}</div>
}
const bloomOptions=[{value:"",label:"Select"},... ["Remember","Understand","Apply","Analyze","Evaluate","Create"].map((label,i)=>({value:`L${i+1}`,label:`L${i+1} — ${label}`}))];
const opts=(a:string[])=>a.map(v=>({value:v,label:v}));

// Completion is topic metadata, not part of the player/package config JSON.
function completionForNewFormat(type:string):Partial<Topic>{
 const completion=defaultCompletionRule(type);
 return {completion,completionThreshold:requiresCompletionThreshold(completion)?defaultCompletionThreshold(completion):undefined};
}

function completionForLibrary(source:Pick<Topic,'type'>&Partial<Pick<Topic,'completion'|'completionThreshold'>>,target:Topic):Partial<Topic>{
 // Replacing a resource with the same format must not reset its topic rule.
 if(source.type===target.type)return {};
 // Retain a resource's explicitly saved rule. An invalid legacy rule is
 // surfaced for correction in the creator, never silently downgraded.
 if(typeof source.completion==='string'&&source.completion.trim()){
  return {completion:source.completion,completionThreshold:source.completionThreshold};
 }
 return completionForNewFormat(source.type);
}

function completionRuleText(topic:Topic):string{
 const rule=resolveCompletionRule(topic);
 if(!rule)return topic.completion?topic.completion+' (review required)':'Completion rule not configured';
 if(!requiresCompletionThreshold(rule))return rule;
 const threshold=resolveCompletionThreshold(topic);
 return rule+(threshold===null?' (percentage required)':' · '+threshold+'%');
}

function TopicCompletionFields({topic,onChange}:{topic:Topic;onChange:(patch:Partial<Topic>)=>void}){
 const rule=resolveCompletionRule(topic);
 const options=completionRulesFor(topic.type);
 const selected=rule||'';
 const threshold=rule&&requiresCompletionThreshold(rule);
 const issue=topic.type?completionRuleError(topic):'';
 const hint=!topic.type?'Select a learning content format to see its available completion rules.':
  rule&&isManualCompletion(topic)?'Learner acknowledges completion using Mark Complete.':
  rule==='Watch percentage'||rule==='Watch full video'?'Automatic completion requires the configured video playback evidence.':
  rule==='Listen percentage'||rule==='Listen full audio'?'Automatic completion requires the configured audio playback evidence.':
  rule==='Page coverage'?'Automatic completion requires the configured percentage of distinct rendered pages.':
  rule==='Slide coverage'?'Automatic completion requires the configured percentage of distinct rendered slides.':
  rule==='Package completion'?'Completion is reported by the compatible learning package runtime.':
  rule==='Interactive completion'?'Completion requires the supported activity runtime or interaction evidence.':
  rule==='Passing score'?'Completion requires a verified score at or above the configured percentage.':
  rule==='External completion'?'Completion requires a result from the linked runtime or module.':'';
 return <>
  <label>Completion rule<Drop value={selected} options={opts(options)} onChange={value=>{
   if(!options.some(option=>option===value))return;
   onChange({completion:value,completionThreshold:requiresCompletionThreshold(value)?(value===rule?topic.completionThreshold??defaultCompletionThreshold(value):defaultCompletionThreshold(value)):undefined});
  }}/></label>
  {rule&&threshold&&<label className={s.completionThresholdField}>{completionThresholdLabel(rule)} *
   <input type="number" min={1} max={100} step="any" inputMode="decimal" value={topic.completionThreshold??defaultCompletionThreshold(rule)} aria-invalid={!!issue} onChange={e=>onChange({completionThreshold:e.target.value})}/>
  </label>}
  {hint&&<small className={s.completionRuleHint}>{hint}</small>}
  {issue&&<small className={s.completionRuleError} role="status">{!rule&&topic.completion?'Previously saved rule: '+topic.completion+'. ':''}{issue}</small>}
 </>;
}

function LabAutoTextarea({value,onChange}:{value:string;onChange:(v:string)=>void}){const ref=useRef<HTMLTextAreaElement>(null);useEffect(()=>{const el=ref.current;if(!el)return;const resize=()=>{el.style.height='auto';el.style.height=`${el.scrollHeight+el.offsetHeight-el.clientHeight}px`;};resize();window.addEventListener('resize',resize);return()=>window.removeEventListener('resize',resize)},[value]);return <textarea ref={ref} rows={3} value={value} onChange={e=>onChange(e.target.value)} style={{minHeight:96,maxHeight:'none',overflowY:'hidden',resize:'none',boxSizing:'border-box',width:'100%'}}/>}
function Summary({value,onChange}:{value:string;onChange:(v:string)=>void}){const ref=useRef<HTMLTextAreaElement>(null);const wrap=(a:string,b=a)=>{const el=ref.current;if(!el)return;const start=el.selectionStart,end=el.selectionEnd;onChange(value.slice(0,start)+a+value.slice(start,end)+b+value.slice(end));el.focus()};return <div className={s.summaryEditor}><div className={s.summaryTools}>{[['B','**'],['I','*'],['U','__'],['Heading','# '],['List','- ']].map(([label,mark])=><button type="button" key={label} onMouseDown={e=>e.preventDefault()} onClick={()=>wrap(mark,label==='Heading'||label==='List'?'':mark)}>{label}</button>)}</div><textarea ref={ref} value={value} onChange={e=>onChange(e.target.value)} placeholder="Enter course summary..."/><small>Markdown formatting</small></div>}
function validLearningUrl(value:string){try{const parsed=new URL(value.trim());return ["http:","https:"].includes(parsed.protocol)&&!parsed.username&&!parsed.password}catch{return false}}
function richHtmlPreview(source:string){return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; media-src https: data:; font-src data:; base-uri 'none'; form-action 'none'; frame-src 'none'"><style>body{margin:24px;font:16px/1.6 Segoe UI,Arial,sans-serif;overflow-wrap:anywhere}img,video{max-width:100%}</style></head><body>${source}</body></html>`;}
function DocumentPreview({document}:{document:SavedDocument}){const [url,U]=useState(''),[error,E]=useState('');useEffect(()=>{let active=true;let objectUrl='';U('');E('');if(!document.pdfKey){E('Confirm the document in the editor to generate its PDF.');return}readPdf(document.pdfKey).then((blob:Blob)=>{if(active){objectUrl=URL.createObjectURL(blob);U(objectUrl)}}).catch(()=>{if(active)E('Saved PDF is unavailable in this browser. Reopen and confirm the document again.')});return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl)}},[document.pdfKey]);return <>{hasProductCards(document.document)?<iframe className={s.documentFrame} style={{width:"100%",height:"65vh",background:"#fff"}} title="Product card preview" sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" srcDoc={productReviewHtml(document.html)}/>:document.richHtml!==undefined?<iframe className={s.documentFrame} style={{width:"100%",height:"65vh",background:"#fff"}} title="Rich HTML5 preview" sandbox="" referrerPolicy="no-referrer" srcDoc={richHtmlPreview(document.richHtml)}/>:<DocumentMaps document={document.document}/>}{error?<p role="alert">{error}</p>:url?<>{document.richHtml===undefined&&!hasProductCards(document.document)&&<iframe className={s.documentFrame} src={`${url}#toolbar=0&navpanes=0&scrollbar=1`} title="Learning document PDF"/>}<a className={s.documentDownload} href={url} download={document.pdfName||'Learning content.pdf'}>Download PDF</a></>:<p>Opening document…</p>}</>}
function WordReview({file}:{file:File}){const host=useRef<HTMLDivElement>(null);const [error,E]=useState('');const [busy,B]=useState(true);useEffect(()=>{let active=true;const target=host.current;if(!target)return;E('');B(true);target.replaceChildren();const shadow=target.shadowRoot||target.attachShadow({mode:'open'});shadow.replaceChildren();const body=document.createElement('div');const styles=document.createElement('div');shadow.append(styles,body);void (async()=>{try{const {renderAsync}=await import('docx-preview');await renderAsync(await file.arrayBuffer(),body,styles,{inWrapper:true,breakPages:true,ignoreWidth:false,ignoreHeight:false,ignoreFonts:false,renderHeaders:true,renderFooters:true,renderFootnotes:true,renderEndnotes:true,useBase64URL:true,renderAltChunks:false});}catch{if(active)E('Unable to render this Word document. Download or replace the original file.');}finally{if(active)B(false)}})();return()=>{active=false;shadow.replaceChildren()}},[file]);return <>{busy&&<p role="status">Preparing formatted Word preview…</p>}{error&&<p role="alert">{error}</p>}<div ref={host} style={{width:'100%',overflow:'auto',maxHeight:'65vh'}}/></>}
// Step 4 content review — local viewers, shared with the existing PDF/DOCX review modal.
/* Read-only, local Office previews. No uploaded file is sent to an external service. */
const children = (node: Element | undefined | null, tag: string): Element[] =>
  node ? Array.from(node.children).filter(child => child.localName === tag) : [];
const child = (node: Element | undefined | null, tag: string) => children(node, tag)[0];
const descendants = (node: Document | Element | undefined | null, tag: string): Element[] =>
  node ? Array.from(node.getElementsByTagNameNS('*', tag)) : [];
const first = (node: Document | Element | undefined | null, tag: string) => descendants(node, tag)[0];
const num = (value: string | null | undefined, fallback = 0) => {
  const n = value == null || value === '' ? NaN : Number(value);
  return Number.isFinite(n) ? n : fallback;
};
const relId = (element: Element, name = 'id') =>
  element.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', name)
  || element.getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', name)
  || element.getAttribute('r:' + name) || '';
const XML_LIMIT = 18 * 1024 * 1024;

async function xml(zip: JSZip, path: string): Promise<Document> {
  const entry = zip.file(path);
  if (!entry) throw Error('Missing document part');
  const value = await entry.async('string');
  if (value.length > XML_LIMIT || /<!DOCTYPE/i.test(value)) throw Error('Unsupported document part');
  const parsed = new DOMParser().parseFromString(value, 'application/xml');
  if (parsed.getElementsByTagName('parsererror').length) throw Error('Invalid document XML');
  return parsed;
}
function insidePath(base: string, target: string) {
  const parts: string[] = [];
  const absolute = target.startsWith('/') ? target.slice(1) : base.slice(0, base.lastIndexOf('/') + 1) + target;
  for (const piece of absolute.split('/')) {
    if (!piece || piece === '.') continue;
    if (piece === '..') { if (!parts.length) return ''; parts.pop(); }
    else parts.push(piece);
  }
  return parts.join('/');
}
async function relationships(zip: JSZip, path: string) {
  const base = path.slice(0, path.lastIndexOf('/') + 1);
  const name = path.slice(base.length);
  const result = new Map<string, {path: string; type: string}>();
  const relPath = base + '_rels/' + name + '.rels';
  if (!zip.file(relPath)) return result;
  for (const rel of descendants(await xml(zip, relPath), 'Relationship')) {
    if (rel.getAttribute('TargetMode') === 'External') continue;
    const target = rel.getAttribute('Target') || '';
    if (/^[a-z][a-z\d+.-]*:/i.test(target)) continue;
    const destination = insidePath(path, target);
    if (destination) result.set(rel.getAttribute('Id') || '', {path: destination, type: rel.getAttribute('Type') || ''});
  }
  return result;
}
async function openArchive(file: File) {
  const {default: Zip} = await import('jszip');
  return Zip.loadAsync(await file.arrayBuffer());
}
type H5PMetadata={
 title:string;
 mainLibrary:string;
 language:string;
 dependencies:string[];
 mainLibraryIncluded:boolean;
};

const H5P_FILE_LIMIT=20*1024*1024;
const H5P_EXPANDED_LIMIT=80*1024*1024;

function h5pInfo(config:string):H5PMetadata|null{
 try{
  const info=JSON.parse(config||'{}')?.h5p;
  if(!info||typeof info.title!=='string'||typeof info.mainLibrary!=='string'||!info.mainLibrary||
     typeof info.language!=='string'||!Array.isArray(info.dependencies)||
     !info.dependencies.every((value:unknown)=>typeof value==='string')||
     typeof info.mainLibraryIncluded!=='boolean')return null;
  return info as H5PMetadata;
 }catch{return null;}
}

async function prepareH5PUpload(file:File):Promise<H5PMetadata>{
 if(!/\.h5p$/i.test(file.name)||!file.size||file.size>H5P_FILE_LIMIT){
  throw Error('Choose a non-empty .h5p package up to 20 MB.');
 }
 let zip:JSZip;
 try{zip=await openArchive(file)}catch{throw Error('Invalid H5P archive. Select a valid .h5p package.');}
 const entries=Object.values(zip.files).filter(entry=>!entry.dir);
 if(!entries.length||entries.length>2000)throw Error('H5P package must contain between 1 and 2000 files.');
 let total=0;
 for(const entry of entries){
  const original=(entry as unknown as {unsafeOriginalName?:string}).unsafeOriginalName||entry.name;
  if(original.includes('\\')||original.startsWith('/')||/^[A-Za-z]:/.test(original)||original.split('/').includes('..')){
   throw Error('H5P package contains an unsafe file path.');
  }
  const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
  if(typeof size!=='number'||!Number.isSafeInteger(size)||size<0)throw Error('Unable to validate the H5P package size.');
  total+=size;
  if(total>H5P_EXPANDED_LIMIT)throw Error('The expanded H5P package exceeds 80 MB.');
 }
 const manifestFile=zip.file('h5p.json');
 const contentFile=zip.file('content/content.json');
 if(!manifestFile||!contentFile)throw Error('H5P package must contain h5p.json and content/content.json.');
 const readJson=async(entry:NonNullable<typeof manifestFile>,limit:number,label:string):Promise<Record<string,unknown>>=>{
  const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
  if(typeof size!=='number'||size>limit)throw Error(label+' exceeds the supported size.');
  try{
   const parsed:unknown=JSON.parse((await entry.async('string')).replace(/^\uFEFF/,''));
   if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();
   return parsed as Record<string,unknown>;
  }catch{throw Error(label+' is not a valid JSON object.');}
 };
 const manifest=await readJson(manifestFile,1024*1024,'H5P manifest');
 await readJson(contentFile,5*1024*1024,'H5P content');
 const mainLibrary=typeof manifest.mainLibrary==='string'?manifest.mainLibrary.trim():'';
 if(!/^[A-Za-z0-9_.-]+$/.test(mainLibrary))throw Error('H5P manifest is missing a valid main library.');
 const raw=Array.isArray(manifest.preloadedDependencies)?manifest.preloadedDependencies:[];
 const dependencies=raw.flatMap((value:unknown)=>{
  if(!value||typeof value!=='object')return [];
  const dep=value as Record<string,unknown>;
  if(typeof dep.machineName!=='string'||!/^[A-Za-z0-9_.-]+$/.test(dep.machineName))return [];
  const major=String(dep.majorVersion??'');
  const minor=String(dep.minorVersion??'');
  return [dep.machineName+(/^\d+$/.test(major)&&/^\d+$/.test(minor)?' '+major+'.'+minor:'')];
 });
 const mainLibraryIncluded=entries.some(entry=>{
  const folder=entry.name.split('/')[0];
  return entry.name===folder+'/library.json'&&(folder===mainLibrary||folder.startsWith(mainLibrary+'-'));
 });
 return {
  title:typeof manifest.title==='string'&&manifest.title.trim()?manifest.title.trim().slice(0,250):file.name,
  mainLibrary,
  language:typeof manifest.language==='string'?manifest.language.slice(0,40):'',
  dependencies:[...new Set(dependencies)],
  mainLibraryIncluded
 };
}

function H5PPackageReview({topic,file}:{topic:Topic;file?:File}){
 const info=h5pInfo(topic.config);
 return <div className={s.h5pReview}>
  {!file||!info?<p role="alert" className={s.completionRuleError}>Saved H5P package metadata or file is unavailable. Replace the file to validate it again.</p>:<>
   <div className={s.h5pReviewHeader}><span>H5P package</span><strong>Structure validated</strong></div>
   <dl>
    <dt>Package title</dt><dd>{info.title}</dd>
    <dt>File</dt><dd>{file.name}</dd>
    <dt>Main library</dt><dd>{info.mainLibrary}</dd>
    <dt>Language</dt><dd>{info.language||'Not specified'}</dd>
    <dt>Declared dependencies</dt><dd>{info.dependencies.length?info.dependencies.join(', '):'Not specified'}</dd>
    <dt>Main library included</dt><dd>{info.mainLibraryIncluded?'Yes':'Not found in archive'}</dd>
    <dt>Completion rule</dt><dd>{completionRuleText(topic)}</dd>
   </dl>
   <p className={s.h5pRuntimeNote}>This is a package configuration preview. Interactive playback requires a compatible H5P runtime and libraries; no learner completion is recorded here.</p>
  </>}
 </div>;
}

function relatedPath(rel: Map<string, {path: string; type: string}>, type: string) {
  return Array.from(rel.values()).find(v => v.type.endsWith('/' + type))?.path;
}
const message = 'Unable to render this file. Use Download file to open the original.';

type SheetRef = {name: string; path: string};
type Cell = {value: string; formula?: string; style?: number};
type CellStyle = {font?: CSSProperties; fill?: string; align?: CSSProperties['textAlign']; format?: string; wrap?: boolean};
type GridData = {cells: Map<string, Cell>; rows: number; cols: number; styles: CellStyle[]; merges: {r: number; c: number; r2: number; c2: number}[]; clipped: boolean; columnWidths?: Map<number,number>};
type Workbook = {zip?: JSZip; sheets: SheetRef[]; strings: string[]; styles: CellStyle[]; csv?: GridData; date1904?: boolean};
const GRID_ROWS = 10000, GRID_COLS = 256, ROW_PAGE = 80, COL_PAGE = 24;
const textValue = (node: Element | undefined) => descendants(node, 't').map(n => n.textContent || '').join('');
const colorHex = (value?: string | null) => value && /^(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value) ? '#' + value.slice(-6) : undefined;
function colName(index: number) {
  let output = '';
  for (let i = index; i > 0; i = Math.floor((i - 1) / 26)) output = String.fromCharCode(65 + (i - 1) % 26) + output;
  return output;
}
function address(value: string) {
  const match = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(value);
  if (!match) return null;
  let c = 0;
  for (const ch of match[1].toUpperCase()) c = c * 26 + ch.charCodeAt(0) - 64;
  return {r: Number(match[2]), c};
}
function parseCSV(input: string): GridData {
  input = input.replace(/^\uFEFF/, '');
  const cells = new Map<string, Cell>();
  let field = '', r = 1, c = 1, rows = 1, cols = 1, quoted = false, clipped = false;
  const commit = () => {
    if (r <= GRID_ROWS && c <= GRID_COLS) {
      if (field !== '') cells.set(r + ':' + c, {value: field});
      rows = Math.max(rows, r); cols = Math.max(cols, c);
    } else clipped = true;
    field = ''; c++;
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '"') {
      if (quoted && input[i + 1] === '"') {field += '"'; i++;}
      else if (quoted || field === '') quoted = !quoted;
      else field += ch;
    } else if (!quoted && ch === ',') commit();
    else if (!quoted && (ch === '\r' || ch === '\n')) {
      commit(); if (ch === '\r' && input[i + 1] === '\n') i++;
      r++; c = 1;
      if (r > GRID_ROWS && i < input.length - 1) {clipped = true; break;}
    } else field += ch;
  }
  if (field || c > 1 || !/[\r\n]$/.test(input)) commit();
  return {cells, rows, cols, styles: [], merges: [], clipped};
}
async function sheetStyles(zip: JSZip, path: string | undefined): Promise<CellStyle[]> {
  if (!path || !zip.file(path)) return [];
  const root = (await xml(zip, path)).documentElement;
  const fonts = children(child(root, 'fonts'), 'font');
  const fills = children(child(root, 'fills'), 'fill');
  const custom = new Map(children(child(root, 'numFmts'), 'numFmt').map(n => [n.getAttribute('numFmtId'), n.getAttribute('formatCode') || '']));
  const builtins: Record<string, string> = {'9':'0%', '10':'0.00%', '14':'m/d/yy', '15':'d-mmm-yy', '16':'d-mmm', '17':'mmm-yy', '22':'m/d/yy h:mm', '2':'0.00', '4':'#,##0.00'};
  return children(child(root, 'cellXfs'), 'xf').map(xf => {
    const font = fonts[num(xf.getAttribute('fontId'))], fill = fills[num(xf.getAttribute('fillId'))];
    const pattern = child(fill, 'patternFill'), alignment = child(xf, 'alignment'), h = alignment?.getAttribute('horizontal');
    return {
      font: font ? {fontWeight: child(font, 'b') ? 700 : undefined, fontStyle: child(font, 'i') ? 'italic' : undefined, color: colorHex(child(font, 'color')?.getAttribute('rgb'))} : undefined,
      fill: pattern?.getAttribute('patternType') === 'solid' ? colorHex(child(pattern, 'fgColor')?.getAttribute('rgb')) : undefined,
      align: h === 'left' || h === 'center' || h === 'right' ? h : undefined,
      wrap: alignment?.getAttribute('wrapText') === '1',
      format: custom.get(xf.getAttribute('numFmtId')) || builtins[xf.getAttribute('numFmtId') || ''],
    };
  });
}
async function readWorkbook(file: File): Promise<Workbook> {
  if (/\.csv$/i.test(file.name)) return {sheets: [{name: 'CSV', path: ''}], strings: [], styles: [], csv: parseCSV(await file.text())};
  const zip = await openArchive(file), path = 'xl/workbook.xml';
  const doc = await xml(zip, path), rel = await relationships(zip, path);
  const sheets = descendants(doc, 'sheet').flatMap((el, i) => {
    const target = rel.get(relId(el));
    return target && target.type.endsWith('/worksheet') ? [{name: el.getAttribute('name') || 'Sheet ' + (i + 1), path: target.path}] : [];
  });
  if (!sheets.length) throw Error('No worksheets');
  const sharedPath = relatedPath(rel, 'sharedStrings');
  const strings = sharedPath && zip.file(sharedPath) ? descendants(await xml(zip, sharedPath), 'si').map(textValue) : [];
  const date1904 = ['1', 'true'].includes(first(doc, 'workbookPr')?.getAttribute('date1904') || '');
  return {zip, sheets, strings, styles: await sheetStyles(zip, relatedPath(rel, 'styles')), date1904};
}
function formatCell(raw: string, format: string | undefined, date1904?: boolean) {
  if (!format || !raw || !Number.isFinite(Number(raw))) return raw;
  const n = Number(raw);
  const code = format.replace(/"[^"]*"|\\./g, '').toLowerCase();
  if (code.includes('%')) return (n * 100).toFixed(code.includes('.00') ? 2 : 0) + '%';
  if (/[yd]/.test(code) && n >= 0 && n <= 2958465) {
    if (!date1904 && n === 60) return '29 Feb 1900';
    const base = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 31);
    const date = new Date(base + (n - (!date1904 && n > 60 ? 1 : 0)) * 86400000);
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString('en-GB', {timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric'}) + (code.includes('h:') ? ' ' + date.toISOString().slice(11,16) : '');
  }
  if (/^#?,?##?0(?:\.0+)?$|^0\.0+$/.test(code)) {
    const digits = code.split('.')[1]?.length || 0;
    return n.toLocaleString('en-US', {useGrouping: code.includes(','), minimumFractionDigits: Math.min(10,digits), maximumFractionDigits: Math.min(10,digits)});
  }
  return raw;
}
async function readSheet(book: Workbook, index: number): Promise<GridData> {
  if (book.csv) return book.csv;
  const doc = await xml(book.zip!, book.sheets[index].path);
  let rows = 1, cols = 1, clipped = false;
  const cells = new Map<string, Cell>();
  let fallbackRow = 0;
  for (const row of descendants(doc, 'row')) {
    fallbackRow = num(row.getAttribute('r'), fallbackRow + 1);
    let fallbackCol = 0;
    for (const el of children(row, 'c')) {
      const point = address(el.getAttribute('r') || '') || {r: fallbackRow, c: fallbackCol + 1};
      fallbackCol = point.c;
      if (point.r < 1 || point.c < 1 || point.r > GRID_ROWS || point.c > GRID_COLS) {clipped = true; continue;}
      rows = Math.max(rows, point.r); cols = Math.max(cols, point.c);
      const raw = child(el, 'v')?.textContent || '', type = el.getAttribute('t'), formula = child(el, 'f')?.textContent || undefined, style = num(el.getAttribute('s'), -1);
      const value = type === 's' ? book.strings[Number(raw)] ?? raw : type === 'inlineStr' ? textValue(child(el, 'is')) : type === 'b' ? (raw === '1' ? 'TRUE' : 'FALSE') : type && type !== 'n' ? raw : formatCell(raw, book.styles[style]?.format, book.date1904);
      cells.set(point.r + ':' + point.c, {value: value || (formula && !raw ? '=' + formula : ''), formula, style});
    }
  }
  const merges: GridData['merges'] = [];
  for (const merge of descendants(doc, 'mergeCell')) {
    const [start, end] = (merge.getAttribute('ref') || '').split(':');
    const a = address(start || ''), b = address(end || '');
    if (!a || !b || a.r > GRID_ROWS || a.c > GRID_COLS || b.r < a.r || b.c < a.c) continue;
    if (b.r > GRID_ROWS || b.c > GRID_COLS) clipped = true;
    const r2 = Math.min(b.r, GRID_ROWS), c2 = Math.min(b.c, GRID_COLS);
    merges.push({r: a.r, c: a.c, r2, c2}); rows = Math.max(rows, r2); cols = Math.max(cols, c2);
  }
  const columnWidths = new Map<number,number>();
  for (const col of descendants(doc, 'col')) {
    const lo = Math.max(1, Math.floor(num(col.getAttribute('min'),1)));
    const hi = Math.min(GRID_COLS, Math.floor(num(col.getAttribute('max'),lo)));
    const width = num(col.getAttribute('width'));
    if (width > 0) for(let c=lo;c<=hi;c++) columnWidths.set(c,Math.max(96,Math.min(360,Math.round(width*7+12))));
  }
  return {cells, rows, cols, styles: book.styles, merges, clipped, columnWidths};
}

function SpreadsheetReview({file}: {file: File}) {
  const [book, setBook] = useState<Workbook | null>(null), [sheet, setSheet] = useState(0), [grid, setGrid] = useState<GridData | null>(null);
  const [rowPage, setRowPage] = useState(0), [colPage, setColPage] = useState(0), [error, setError] = useState('');
  useEffect(() => {
    let active = true; setBook(null); setGrid(null); setError(''); setSheet(0); setRowPage(0); setColPage(0);
    readWorkbook(file).then(value => {if (active) setBook(value);}).catch(() => {if (active) setError(message);});
    return () => {active = false;};
  }, [file]);
  useEffect(() => {
    if (!book) return;
    let active = true; setGrid(null); setError(''); setRowPage(0); setColPage(0);
    readSheet(book, sheet).then(value => {if (active) setGrid(value);}).catch(() => {if (active) setError(message);});
    return () => {active = false;};
  }, [book, sheet]);
  const startRow = rowPage * ROW_PAGE + 1, startCol = colPage * COL_PAGE + 1;
  const endRow = grid ? Math.min(startRow + ROW_PAGE - 1, grid.rows) : 0;
  const endCol = grid ? Math.min(startCol + COL_PAGE - 1, grid.cols) : 0;
  const visibleRows = grid ? Array.from({length: Math.max(0, endRow - startRow + 1)}, (_, i) => startRow + i) : [];
  const visibleCols = grid ? Array.from({length: Math.max(0, endCol - startCol + 1)}, (_, i) => startCol + i) : [];
  // Clip merged ranges at page boundaries, without hiding the original cell value.
  const covered = new Map<string, {r: number; c: number; rowSpan: number; colSpan: number; show: boolean}>();
  if (grid) for (const m of grid.merges) {
    const top = Math.max(startRow, m.r), left = Math.max(startCol, m.c), bottom = Math.min(endRow, m.r2), right = Math.min(endCol, m.c2);
    for (let r = top; r <= bottom; r++) for (let c = left; c <= right; c++) covered.set(r + ':' + c, {r: m.r, c: m.c, rowSpan: bottom - top + 1, colSpan: right - left + 1, show: r === top && c === left});
  }
  const columnWidths=visibleCols.map(c=>{
    const configured=grid?.columnWidths?.get(c);
    if(configured)return configured;
    let chars=10;
    for(const r of visibleRows){
      const merged=covered.get(r+':'+c);
      if(merged&&merged.colSpan>1)continue;
      const value=grid?.cells.get(r+':'+c)?.value||'';
      for(const line of value.slice(0,256).split(/\r?\n/))chars=Math.max(chars,Math.min(46,line.length));
    }
    return Math.max(104,Math.min(340,chars*7+28));
  });
  const tableWidth=48+columnWidths.reduce((total,w)=>total+w,0);
  return <div className={s.formatReview+' '+s.spreadsheetReview}>
    <div className={s.formatHeading}><strong title={file.name}>{file.name}</strong><small>{book ? book.sheets.length + ' worksheet' + (book.sheets.length === 1 ? '' : 's') : 'Spreadsheet'}</small></div>
    {book && <div className={s.sheetTabs} aria-label="Worksheets">{book.sheets.map((item, i) => <button type="button" key={i} aria-pressed={sheet === i} onClick={() => setSheet(i)}>{item.name}</button>)}</div>}
    {error ? <p role="alert" className={s.formatError}>{error}</p> : !grid ? <p role="status">Preparing worksheet…</p> : <>
      <div className={s.formatToolbar+' '+s.sheetToolbar}>
        <div className={s.sheetPageGroup}><span>Rows {startRow}–{endRow} of {grid.rows}</span>{grid.rows>ROW_PAGE&&<div className={s.sheetPageButtons}><button type="button" disabled={!rowPage} onClick={() => setRowPage(v => v - 1)}>← Back rows</button><button type="button" disabled={endRow >= grid.rows} onClick={() => setRowPage(v => v + 1)}>Next rows →</button></div>}</div>
        <div className={s.sheetPageGroup}><span>Columns {colName(startCol)}–{colName(endCol)}</span>{grid.cols>COL_PAGE&&<div className={s.sheetPageButtons}><button type="button" disabled={!colPage} onClick={() => setColPage(v => v - 1)}>← Back columns</button><button type="button" disabled={endCol >= grid.cols} onClick={() => setColPage(v => v + 1)}>Next columns →</button></div>}</div>
      </div>
      <div key={sheet+':'+rowPage+':'+colPage} className={s.sheetViewport} tabIndex={0} aria-label="Worksheet preview"><table className={s.sheetTable} style={{width:'max(100%, '+tableWidth+'px)'}} aria-label={book?.sheets[sheet]?.name || 'Worksheet'}><colgroup><col style={{width:48}}/>{visibleCols.map((c,i)=><col key={c} style={{width:columnWidths[i]}}/>)}</colgroup><thead><tr><th scope="col">#</th>{visibleCols.map(c => <th scope="col" key={c}>{colName(c)}</th>)}</tr></thead><tbody>{visibleRows.map(r => <tr key={r}><th scope="row">{r}</th>{visibleCols.map(c => {
        const m = covered.get(r + ':' + c);
        if (m && !m.show) return null;
        const cell = grid.cells.get((m?.r ?? r) + ':' + (m?.c ?? c)), style = grid.styles[cell?.style ?? -1];
        return <td key={c} rowSpan={m?.rowSpan} colSpan={m?.colSpan} style={{...style?.font, backgroundColor: style?.fill, textAlign: style?.align, whiteSpace: style?.wrap ? 'pre-wrap' : undefined}} title={cell?.formula ? '=' + cell.formula : cell?.value}>{cell?.value || ''}</td>;
      })}</tr>)}</tbody></table></div>
      <small className={s.formatNote}>{grid.clipped ? 'Preview limited to 10,000 rows and 256 columns. Download the original for the complete worksheet. ' : ''}Read-only preview. Formulas show saved results; calculations, charts and macros are not executed.</small>
    </>}
  </div>;
}

type Deck = {zip: JSZip; slides: string[]; width: number; height: number};
type SlideText = {text: string; style: CSSProperties};
type Paragraph = {runs: SlideText[]; style: CSSProperties};
type SlideShape = {kind: 'shape' | 'image' | 'table' | 'unsupported'; style: CSSProperties; paragraphs?: Paragraph[]; src?: string; rows?: string[][]; label?: string};
type Slide = {background: string; shapes: SlideShape[]};
const EMU = 9525;
const px = (value: string | null | undefined) => num(value) / EMU;
type Palette = Record<string, string>;
const defaultPalette: Palette = {dk1:'#111111', lt1:'#ffffff', dk2:'#334155', lt2:'#e2e8f0', accent1:'#4472c4', accent2:'#ed7d31', accent3:'#a5a5a5', accent4:'#ffc000', accent5:'#5b9bd5', accent6:'#70ad47', hlink:'#0563c1', folHlink:'#954f72'};
function drawColor(node: Element | undefined, palette: Palette) {
  if (!node) return undefined;
  const color = child(node, 'srgbClr') || child(node, 'schemeClr') || child(node, 'sysClr') || child(node, 'prstClr');
  if (!color) return undefined;
  const v = color.getAttribute('val') || '';
  const aliases: Record<string,string> = {tx1:'dk1', tx2:'dk2', bg1:'lt1', bg2:'lt2'};
  return color.localName === 'schemeClr' ? palette[aliases[v] || v] : colorHex(color.getAttribute('lastClr') || v);
}
async function readDeck(file: File): Promise<Deck> {
  const zip = await openArchive(file), path = 'ppt/presentation.xml', presentation = await xml(zip, path), rel = await relationships(zip, path);
  const slides = children(first(presentation, 'sldIdLst'), 'sldId').flatMap(el => {
    const target = rel.get(relId(el)); return target && target.type.endsWith('/slide') ? [target.path] : [];
  });
  if (!slides.length) throw Error('No slides');
  const size = first(presentation, 'sldSz');
  return {zip, slides, width: Math.max(1, px(size?.getAttribute('cx')) || 960), height: Math.max(1, px(size?.getAttribute('cy')) || 540)};
}
function placeholder(el: Element, parents: (Document | undefined)[]) {
  const ph = first(el, 'ph'); if (!ph) return [];
  const idx = ph.getAttribute('idx'), type = ph.getAttribute('type') || 'body';
  return parents.map(doc => {
    const shapes = children(first(doc, 'spTree'), 'sp');
    return shapes.find(shape => {
      const p = first(shape, 'ph'); return p && idx !== null && p.getAttribute('idx') === idx;
    }) || shapes.find(shape => {const p = first(shape, 'ph'); return p && (p.getAttribute('type') || 'body') === type;});
  }).filter((element): element is Element => !!element);
}
function textParagraphs(body: Element | undefined, fallbackBodies: Element[], palette: Palette, title: boolean): Paragraph[] {
  return children(body, 'p').map(p => {
    const pp = child(p, 'pPr'), level = Math.max(0,Math.min(8,num(pp?.getAttribute('lvl'))));
    const inherited = fallbackBodies.map(b => child(child(b,'lstStyle'), 'lvl' + (level + 1) + 'pPr') || child(children(b, 'p')[level] || children(b,'p')[0], 'pPr')).filter(Boolean);
    const defaults = [child(pp,'defRPr'),...inherited.map(v => child(v,'defRPr'))];
    const pAttr = (key: string) => [pp,...inherited].map(v => v?.getAttribute(key)).find(v => v != null);
    const runStyle = (rp: Element | undefined): CSSProperties => {
      const candidates = [rp,...defaults];
      const attr = (key: string) => candidates.map(v => v?.getAttribute(key)).find(v => v != null);
      const color = candidates.map(v => drawColor(child(v,'solidFill'),palette)).find(Boolean);
      const family = candidates.map(v => child(v,'latin')?.getAttribute('typeface')).find(v => v && !v.startsWith('+'));
      return {fontFamily: family || 'Arial, sans-serif', fontSize: Math.min(240,Math.max(6,num(attr('sz'),title?3200:2000)/100*4/3)), fontWeight: attr('b') === '1' ? 700 : undefined, fontStyle: attr('i') === '1' ? 'italic' : undefined, textDecoration: attr('u') && attr('u') !== 'none' ? 'underline' : undefined, color: color || palette.dk1};
    };
    const runs: SlideText[] = [];
    const bullet = child(pp,'buChar')?.getAttribute('char');
    if (bullet) runs.push({text: bullet + ' ', style: runStyle(undefined)});
    for (const r of Array.from(p.children)) {
      if (r.localName === 'br') runs.push({text:'\n',style:runStyle(undefined)});
      if (r.localName === 'r' || r.localName === 'fld') runs.push({text:child(r,'t')?.textContent || '',style:runStyle(child(r,'rPr'))});
    }
    const a = pAttr('algn');
    return {runs,style:{textAlign:a==='ctr'?'center':a==='r'?'right':a==='just'?'justify':'left', marginLeft: Math.max(0,px(pAttr('marL'))), marginTop: num(child(child(pp,'spcBef'),'spcPts')?.getAttribute('val')) / 100 * 4 / 3, marginBottom: 0, lineHeight: 1.15}};
  });
}
async function readSlide(deck: Deck, index: number, objectUrls: string[]): Promise<Slide> {
  const {zip} = deck, path = deck.slides[index], doc = await xml(zip,path), rel = await relationships(zip,path);
  const layoutPath = relatedPath(rel,'slideLayout');
  const layout = layoutPath && zip.file(layoutPath) ? await xml(zip,layoutPath) : undefined;
  const layoutRel = layoutPath ? await relationships(zip,layoutPath) : new Map<string,{path:string;type:string}>();
  const masterPath = relatedPath(layoutRel,'slideMaster');
  const master = masterPath && zip.file(masterPath) ? await xml(zip,masterPath) : undefined;
  const masterRel = masterPath ? await relationships(zip,masterPath) : new Map<string,{path:string;type:string}>();
  const themePath = relatedPath(masterRel,'theme') || relatedPath(rel,'theme');
  const palette = {...defaultPalette};
  if (themePath && zip.file(themePath)) {
    const scheme = first(await xml(zip,themePath),'clrScheme');
    if (scheme) for (const node of Array.from(scheme.children)) {const c = drawColor(node,palette); if(c) palette[node.localName]=c;}
  }
  const background = [doc,layout,master].map(d => drawColor(child(child(first(d,'bg'),'bgPr'),'solidFill'),palette)).find(Boolean) || palette.lt1;
  const shapes: SlideShape[] = [];
  type Transform = {x:number;y:number;sx:number;sy:number};
  async function walk(tree: Element | undefined, transform: Transform, refs: typeof rel, inherited: (Document | undefined)[], skipPlaceholders: boolean) {
    if (!tree) return;
    for (const el of Array.from(tree.children)) {
      if (shapes.length >= 300) break;
      const tag = el.localName;
      if (tag === 'grpSp') {
        const xf=child(child(el,'grpSpPr'),'xfrm'), off=child(xf,'off'), ext=child(xf,'ext'), co=child(xf,'chOff'), ce=child(xf,'chExt');
        const sx=px(ext?.getAttribute('cx'))/(px(ce?.getAttribute('cx'))||1), sy=px(ext?.getAttribute('cy'))/(px(ce?.getAttribute('cy'))||1);
        await walk(el,{x:transform.x+(px(off?.getAttribute('x'))-px(co?.getAttribute('x'))*sx)*transform.sx,y:transform.y+(px(off?.getAttribute('y'))-px(co?.getAttribute('y'))*sy)*transform.sy,sx:transform.sx*sx,sy:transform.sy*sy},refs,inherited,skipPlaceholders);
        continue;
      }
      if (!['sp','pic','graphicFrame','cxnSp'].includes(tag) || (skipPlaceholders && first(el,'ph'))) continue;
      const parents=placeholder(el,inherited), sp=child(el,'spPr');
      const xf=child(el,'xfrm')||child(sp,'xfrm')||parents.map(p=>child(child(p,'spPr'),'xfrm')).find(Boolean);
      const off=child(xf,'off'), ext=child(xf,'ext');
      if (!off || !ext) continue;
      const w=Math.max(1,px(ext.getAttribute('cx'))*transform.sx), h=Math.max(1,px(ext.getAttribute('cy'))*transform.sy);
      const style: CSSProperties={left:transform.x+px(off.getAttribute('x'))*transform.sx,top:transform.y+px(off.getAttribute('y'))*transform.sy,width:w,height:h,transform:num(xf?.getAttribute('rot'))? 'rotate('+num(xf?.getAttribute('rot'))/60000+'deg)':undefined};
      if (tag==='pic') {
        const blip=first(el,'blip'), entry=relId(blip||el,'embed'), imagePath=refs.get(entry)?.path;
        const extn=imagePath?.split('.').pop()?.toLowerCase()||'';
        const mime:Record<string,string>={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',bmp:'image/bmp'};
        if(imagePath && mime[extn] && zip.file(imagePath)) {
          const bytes=await zip.file(imagePath)!.async('uint8array');
          if(bytes.byteLength<=20*1024*1024){const src=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:mime[extn]}));objectUrls.push(src);shapes.push({kind:'image',style,src,label:first(el,'cNvPr')?.getAttribute('descr')||''});}
        } else shapes.push({kind:'unsupported',style,label:'Image preview unavailable'});
        continue;
      }
      if(tag==='graphicFrame'){
        const table=first(el,'tbl');
        shapes.push(table?{kind:'table',style,rows:children(table,'tr').map(row=>children(row,'tc').map(cell=>descendants(cell,'t').map(t=>t.textContent||'').join(' ')))}:{kind:'unsupported',style,label:'Chart or embedded object — view in original'});
        continue;
      }
      const fill=drawColor(child(sp,'solidFill'),palette), line=child(sp,'ln'), border=drawColor(child(line,'solidFill'),palette), geometry=child(sp,'prstGeom')?.getAttribute('prst');
      const body=child(el,'txBody'), bodyProps=child(body,'bodyPr') || parents.map(p=>child(child(p,'txBody'),'bodyPr')).find(Boolean);
      const anchor=bodyProps?.getAttribute('anchor');
      const fallbackBodies=parents.map(p=>child(p,'txBody')).filter((p):p is Element=>!!p);
      const title=['title','ctrTitle'].includes(first(el,'ph')?.getAttribute('type')||'');
      Object.assign(style,{backgroundColor:child(sp,'noFill')?'transparent':fill,border:border?'solid '+Math.max(1,px(line?.getAttribute('w')))+'px '+border:undefined,borderRadius:geometry==='ellipse'?'50%':geometry==='roundRect'?12:0,padding:[px(bodyProps?.getAttribute('tIns')||'45720'),px(bodyProps?.getAttribute('rIns')||'91440'),px(bodyProps?.getAttribute('bIns')||'45720'),px(bodyProps?.getAttribute('lIns')||'91440')].map(v=>v+'px').join(' '),justifyContent:anchor==='ctr'?'center':anchor==='b'?'flex-end':'flex-start'});
      shapes.push({kind:'shape',style,paragraphs:textParagraphs(body,fallbackBodies,palette,title)});
    }
  }
  const origin={x:0,y:0,sx:1,sy:1};
  if(doc.documentElement.getAttribute('showMasterSp')!=='0' && layout?.documentElement.getAttribute('showMasterSp')!=='0') await walk(first(master,'spTree'),origin,masterRel,[],true);
  await walk(first(layout,'spTree'),origin,layoutRel,[master],true);
  await walk(first(doc,'spTree'),origin,rel,[layout,master],false);
  return {background,shapes};
}

function slideFit(width:number,height:number,slideWidth:number,slideHeight:number){
  if(width<=0||height<=0||slideWidth<=0||slideHeight<=0)return 0;
  return Math.min(width/slideWidth,height/slideHeight);
}
function PowerPointReview({file}:{file:File}) {
  const [deck,setDeck]=useState<Deck|null>(null),[index,setIndex]=useState(0),[slide,setSlide]=useState<Slide|null>(null),[error,setError]=useState('');
  const [available,setAvailable]=useState({width:0,height:0});
  const frame=useRef<HTMLDivElement>(null);
  useEffect(()=>{let active=true;setDeck(null);setIndex(0);setSlide(null);setError('');readDeck(file).then(v=>{if(active)setDeck(v)}).catch(()=>{if(active)setError(message)});return()=>{active=false}},[file]);
  useEffect(()=>{if(!deck)return;let active=true;const urls:string[]=[];setSlide(null);setError('');readSlide(deck,index,urls).then(v=>{if(active)setSlide(v)}).catch(()=>{if(active)setError(message)}).finally(()=>{if(!active)urls.splice(0).forEach(u=>URL.revokeObjectURL(u))});return()=>{active=false;urls.splice(0).forEach(u=>URL.revokeObjectURL(u))}},[deck,index]);
  useEffect(()=>{
    const el=frame.current;if(!el)return;
    const measure=()=>{
      const css=window.getComputedStyle(el);
      const width=Math.max(0,el.clientWidth-(parseFloat(css.paddingLeft)||0)-(parseFloat(css.paddingRight)||0));
      const height=Math.max(0,el.clientHeight-(parseFloat(css.paddingTop)||0)-(parseFloat(css.paddingBottom)||0));
      setAvailable(previous=>previous.width===width&&previous.height===height?previous:{width,height});
    };
    measure();
    const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(measure):undefined;
    observer?.observe(el);window.addEventListener('resize',measure);
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure)};
  },[]);
  const scale=deck?slideFit(available.width,available.height,deck.width,deck.height):0;
  return <div className={s.formatReview+' '+s.powerPointReview}>
    <div className={s.formatHeading}><strong title={file.name}>{file.name}</strong><small>{deck?deck.slides.length+' slides':'PowerPoint presentation'}</small></div>
    {deck&&<div className={s.formatToolbar+' '+s.slideToolbar}><button type="button" disabled={!index} onClick={()=>setIndex(v=>v-1)}>← Back</button><label className={s.slideSelect}>Slide <select aria-label="Select slide" value={index} onChange={e=>setIndex(Number(e.target.value))}>{deck.slides.map((_,i)=><option key={i} value={i}>{i+1} of {deck.slides.length}</option>)}</select></label><button type="button" disabled={index>=deck.slides.length-1} onClick={()=>setIndex(v=>v+1)}>Next →</button></div>}
    <div className={s.slideViewport} ref={frame}>
      {error?<p role="alert" className={s.formatError}>{error}</p>:!deck||!slide||!scale?<p role="status">Preparing slide…</p>:<div className={s.slideSurface} style={{width:deck.width*scale,height:deck.height*scale}}><div className={s.slideCanvas} style={{width:deck.width,height:deck.height,background:slide.background,transform:'scale('+scale+')'}} aria-label={'Slide '+(index+1)}>
        {slide.shapes.map((shape,i)=>shape.kind==='image'?<img key={i} className={s.slideImage} src={shape.src} alt={shape.label||''} style={shape.style}/>:shape.kind==='table'?<div key={i} className={s.slideObject} style={shape.style}><table className={s.slideTable}><tbody>{shape.rows?.map((row,r)=><tr key={r}>{row.map((cell,c)=><td key={c}>{cell}</td>)}</tr>)}</tbody></table></div>:shape.kind==='unsupported'?<div key={i} className={s.slideObject} style={shape.style}>{shape.label}</div>:<div key={i} className={s.slideShape} style={shape.style}>{shape.paragraphs?.map((p,j)=><div key={j} style={p.style}>{p.runs.map((run,k)=><span key={k} style={run.style}>{run.text}</span>)}</div>)}</div>)}
      </div></div>}
    </div>
    <small className={s.formatNote}>Visual preview of slide text, layout, tables and supported images. Complex graphics, custom fonts, transitions and animations may differ from the original PowerPoint.</small>
  </div>;
}

function AudioReview({source,title}:{source:string;title:string}) {
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  return <div className={s.formatReview}><div className={s.audioReview}><div className={s.audioIcon} aria-hidden="true"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 14v-3a9 9 0 0 1 18 0v3M3 13h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H4a1 1 0 0 1-1-1zM21 13h-2a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a1 1 0 0 0 1-1z"/></svg></div><div className={s.formatHeading}><strong>{title}</strong><small>Audio / Podcast</small></div><audio key={source} controls preload="metadata" src={source} onError={()=>setFailed(true)} aria-label={'Play '+title}/>{failed&&<p role="alert" className={s.formatError}>This audio could not be played. Open or download the original file to try another player.</p>}</div></div>;
}

function videoEmbed(url:URL){
  const host=url.hostname.toLowerCase(),parts=url.pathname.split('/').filter(Boolean);
  if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com','youtube-nocookie.com'].includes(host)){
    const video=host==='youtu.be'?parts[0]:url.pathname==='/watch'?url.searchParams.get('v'):['embed','shorts','live','v'].includes(parts[0])?parts[1]:null;
    if(video&&/^[A-Za-z0-9_-]{11}$/.test(video)){
      const params=new URLSearchParams({playsinline:'1',rel:'0'});
      const timestamp=url.searchParams.get('start')||url.searchParams.get('t')||'';
      const units=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(timestamp);
      const seconds=/^\d+$/.test(timestamp)?Number(timestamp):units?Number(units[1]||0)*3600+Number(units[2]||0)*60+Number(units[3]||0):0;
      if(Number.isSafeInteger(seconds)&&seconds>0)params.set('start',String(seconds));
      return 'https://www.youtube-nocookie.com/embed/'+video+'?'+params.toString();
    }
  }else if(['vimeo.com','www.vimeo.com','player.vimeo.com'].includes(host)){
    const video=parts[0]==='video'?parts[1]:parts[0];
    if(video&&/^\d+$/.test(video)){
      const hash=url.searchParams.get('h')||(parts[0]==='video'?parts[2]:parts[1]);
      return 'https://player.vimeo.com/video/'+video+(hash&&/^[a-z0-9]+$/i.test(hash)?'?h='+encodeURIComponent(hash):'');
    }
  }
  return '';
}
/* A remote PDF is opened through the same native PDF frame once CORS allows
   a bounded, verified PDF response. The original link remains available. */
function LinkedPdfReview({source,title}:{source:string;title:string}) {
  const [local,setLocal]=useState(''),[error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();let active=true,objectUrl='';
    setLocal('');setError('');
    void (async()=>{
      try{
        const response=await fetch(source,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer'});
        if(!response.ok||!response.body)throw Error();
        const limit=20*1024*1024;
        if(Number(response.headers.get('content-length')||0)>limit)throw Error();
        const reader=response.body.getReader(),parts:BlobPart[]=[];
        let length=0;
        try{
          while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>limit){await reader.cancel();throw Error();}parts.push(new Uint8Array(value));}
        }finally{reader.releaseLock();}
        if(!active)return;
        const pdf=new Blob(parts,{type:'application/pdf'});
        const signature=await pdf.slice(0,1024).text();if(!signature.startsWith('%PDF-'))throw Error();
        if(!active)return;
        objectUrl=URL.createObjectURL(pdf);setLocal(objectUrl);
      }catch{if(active)setError('The PDF provider blocks in-app access or the file exceeds 20 MB. Open the original link.');}
    })();
    return()=>{active=false;controller.abort();if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[source]);
  return error?<p role="alert" className={s.formatError}>{error}</p>:local?<iframe className={s.documentFrame} src={local+'#toolbar=0&navpanes=0&scrollbar=1'} title={title||'Linked PDF'}/>:<p role="status">Preparing linked PDF…</p>;
}

function TextbookReview({source,file,title}:{source:string;file?:File;title:string}){
 const [pdf,setPdf]=useState<import('pdfjs-dist').PDFDocumentProxy|null>(null);
 const [page,setPage]=useState(1),[zoom,setZoom]=useState(100),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const [chapters,setChapters]=useState<{title:string;page:number}[]>([]);
 const canvas=useRef<HTMLCanvasElement>(null);
 const selected=file;
 useEffect(()=>{let active=true;let task:ReturnType<typeof import('pdfjs-dist').getDocument>|undefined;
 setPdf(null);setPage(1);setChapters([]);setError('');setLoading(true);
 void (async()=>{try{
 const lib=await import('pdfjs-dist');if(!active)return;
 lib.GlobalWorkerOptions.workerSrc='/assets/pdfjs/pdf.worker.min.mjs';
 const options={cMapUrl:'/assets/pdfjs/cmaps/',cMapPacked:true,standardFontDataUrl:'/assets/pdfjs/standard_fonts/'};
 if(selected){if(selected.size>80*1024*1024)throw Error('PDF must be at most 80 MB.');const data=new Uint8Array(await selected.arrayBuffer());if(!active)return;task=lib.getDocument({...options,data});}
 else {if(!validLearningUrl(source))throw Error('Choose a PDF or enter a valid textbook URL.');task=lib.getDocument({...options,url:source,withCredentials:false});}
 const doc=await task.promise;if(!active)return;setPdf(doc);setLoading(false);
 const outline=await doc.getOutline();const items:{title:string;page:number}[]=[];
 const walk=async(nodes:NonNullable<typeof outline>)=>{for(const node of nodes){if(!active)return;try{const dest=typeof node.dest==='string'?await doc.getDestination(node.dest):node.dest;if(Array.isArray(dest)&&dest.length){const ref=dest[0];const index=typeof ref==='number'?ref:await doc.getPageIndex(ref);if(index>=0&&index<doc.numPages)items.push({title:node.title,page:index+1});}}catch{}if(node.items?.length)await walk(node.items);}};
 if(outline)await walk(outline);if(active)setChapters(items);
 }catch(e){if(active){setLoading(false);setError('Unable to load the textbook PDF. The URL may be a webpage or the publisher may block PDF access. Download the PDF and upload it in the content creation form. '+(e instanceof Error?e.message:''));}}})();
 return()=>{active=false;if(task)void task.destroy().catch(()=>{});};},[source,selected]);
 useEffect(()=>{if(!pdf)return;let active=true;let render:import('pdfjs-dist').RenderTask|undefined;
 void (async()=>{try{const p=await pdf.getPage(page);if(!active||!canvas.current)return;const viewport=p.getViewport({scale:zoom/100*1.25});const c=canvas.current;const ctx=c.getContext('2d');if(!ctx)throw Error('Canvas unavailable');c.width=Math.ceil(viewport.width);c.height=Math.ceil(viewport.height);render=p.render({canvasContext:ctx,viewport});await render.promise;}catch(e){if(active)setError(e instanceof Error?e.message:'Unable to render page.');}})();return()=>{active=false;render?.cancel();};},[pdf,page,zoom]);
 return <div className={s.textbookReview}><div className={s.textbookSource}>

 {validLearningUrl(source)&&<a href={source} target="_blank" rel="noopener noreferrer">Open original textbook ↗</a>}
 </div>{loading&&<p role="status">Loading textbook…</p>}{error&&<p role="alert" className={s.formatError}>{error}</p>}
 {pdf&&<><div className={s.textbookToolbar}>{chapters.length>0&&<select className={s.textbookChapters} aria-label="Textbook chapters" value="" onChange={e=>{if(e.target.value)setPage(Number(e.target.value));}}><option value="">Contents / chapters</option>{chapters.map((c,i)=><option key={i} value={c.page}>{c.title}</option>)}</select>}<div className={s.textbookPageGroup}><button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Back</button><label className={s.textbookPageField}>Page <input aria-label="Page number" type="number" min={1} max={pdf.numPages} value={page} onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n)&&n>=1&&n<=pdf.numPages)setPage(n);}}/></label><span>of {pdf.numPages}</span><button type="button" disabled={page>=pdf.numPages} onClick={()=>setPage(p=>p+1)}>Next</button></div><div className={s.textbookZoomGroup}><button type="button" disabled={zoom<=50} onClick={()=>setZoom(z=>z-25)}>−</button><span>{zoom}%</span><button type="button" disabled={zoom>=200} onClick={()=>setZoom(z=>z+25)}>+</button></div></div><div className={s.textbookViewport}><canvas ref={canvas} aria-label={`${title||'Textbook'} page ${page}`} style={{display:'block',margin:'0 auto'}}/></div></>}
 </div>;
}

function WebsiteReview({source,title}:{source:string;title:string}){
 const [embed,setEmbed]=useState(false);
 if(!validLearningUrl(source))return <p role="alert">Enter a valid HTTP or HTTPS URL.</p>;
 return <div className={s.linkedReview}><div className={s.savedDocument}><div className={s.documentIdentity}><div><strong>{title||'External Website'}</strong><small style={{overflowWrap:'anywhere'}}>{source}</small></div></div><div className={s.documentActions}><a href={source} target="_blank" rel="noopener noreferrer">Open Website ↗</a><button type="button" onClick={()=>setEmbed(v=>!v)}>{embed?'Hide Preview':'Embedded Preview'}</button></div></div><small>Some providers block embedded access. Open the website directly if the preview is unavailable.</small>{embed&&<iframe className={s.linkWebsite} title={title||'External website'} src={source} sandbox="allow-scripts allow-forms" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>}</div>;
}

function LtiProviderReview({topic}:{topic:Topic}){
 const reference=(topic.config||topic.source||'').trim();
 const href=validLearningUrl(reference)?reference:'';
 const provider=href?new URL(href).hostname:reference;
 return <div className={s.ltiReview}>
   <div className={s.ltiIdentity}><StructureIcon name="package"/><div><strong>{topic.title||'External Learning Tool'}</strong><small>LTI 1.3 Advantage</small></div></div>
   <dl className={s.ltiDetails}><dt>Provider / resource</dt><dd>{provider||'Not specified'}</dd><dt>Registration</dt><dd>Not verified — integration required</dd><dt>Authentication</dt><dd>OIDC / signed LTI launch</dd><dt>Grade synchronization</dt><dd>Not connected</dd></dl>
   <p className={s.ltiNotice} role="status">This is a configuration preview. Register the tool with NeuroLXP before launching learning content. A provider URL alone cannot initiate an LTI session.</p>
   <div className={s.ltiActions}>{href&&<a href={href} target="_blank" rel="noopener noreferrer">Open provider website ↗</a>}<button type="button" disabled>Launch Learning Tool</button></div>
 </div>;
}

function LinkedContentReview({source,title,type}:{source:string;title:string;type:string}){
  const [failed,setFailed]=useState(false);
  useEffect(()=>setFailed(false),[source]);
  let url:URL;
  try{url=new URL(source.trim());if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();}catch{return <p role="alert" className={s.formatError}>Enter a valid HTTP or HTTPS URL.</p>}
  const href=url.href,embed=videoEmbed(url),ext=url.pathname.split('.').pop()?.toLowerCase()||'';
  const meeting=['Zoom','Microsoft Teams','Google Meet'].includes(type);
  const directAudio=['mp3','wav','m4a','aac','flac','oga','opus','ogg'].includes(ext);
  const directVideo=['mp4','webm','mov','m4v','ogv'].includes(ext);
  const directImage=['png','jpg','jpeg','gif','webp','bmp','avif'].includes(ext);
  const provider=['youtu.be','youtube.com','www.youtube.com','m.youtube.com','youtube-nocookie.com','www.youtube-nocookie.com','vimeo.com','www.vimeo.com','player.vimeo.com'].includes(url.hostname.toLowerCase());
  // Render the actual player / webpage in the existing review modal, not a link-only placeholder.
  return <div className={s.linkedReview}>
    {meeting?<p>Meeting participation is handled in its own platform.</p>:embed?<iframe
      key={embed}
      className={s.linkVideo}
      title={title||'Linked video player'}
      src={embed}
      loading="eager"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      onError={()=>setFailed(true)}
    />:provider?<p role="alert" className={s.formatError}>Use an individual video link to preview this video here.</p>:directAudio?<AudioReview source={href} title={title||'Linked audio'}/>:directVideo?<video key={href} controls playsInline preload="metadata" className={s.linkMedia} src={href} onError={()=>setFailed(true)}/>:directImage?<img className={s.linkMedia} src={href} alt={title||'Linked image'} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:ext==='pdf'?<LinkedPdfReview source={href} title={title}/>:<iframe className={s.linkWebsite} key={href} title={title||'Linked website preview'} src={href} sandbox="allow-scripts" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>}
    {failed&&<p className={s.formatError} role="alert">The embedded content could not load.</p>}
    <div className={s.linkFallback}>
      <small>{meeting?'Open the session in its provider.':'If the provider blocks the preview,'}</small>
      <a href={href} target="_blank" rel="noopener noreferrer">{meeting?'Join session':'open the original content'} ↗</a>
    </div>
  </div>;
}


// Interactive HTML5 only — open the uploaded package without using the SCORM runtime.
const HTML5_EXPANDED_LIMIT=48*1024*1024;
async function html5Archive(file:File){
 if(!/\.zip$/i.test(file.name)||!file.size||file.size>20*1024*1024)throw Error('Choose a non-empty HTML5 ZIP up to 20 MB.');
 const zip=await openArchive(file);
 const entries=Object.values(zip.files).filter(entry=>!entry.dir);
 if(entries.length>1000)throw Error('The HTML5 package contains too many files.');
 let total=0;
 for(const entry of entries){
  const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
  if(typeof size!=='number'||!Number.isSafeInteger(size)||size<0)throw Error('Unable to validate the HTML5 package size.');
  total+=size;
  if(total>HTML5_EXPANDED_LIMIT)throw Error('The expanded HTML5 package exceeds 48 MB.');
 }
 const indexes=entries.map(entry=>entry.name).filter(name=>!name.startsWith('__MACOSX/')&&/(^|\/)index\.html?$/i.test(name));
 const root=indexes.find(name=>/^index\.html?$/i.test(name));
 const sorted=indexes.sort((a,b)=>a.split('/').length-b.split('/').length);
 const entryPath=root||(sorted.length&&(!sorted[1]||sorted[0].split('/').length<sorted[1].split('/').length)?sorted[0]:'');
 if(!entryPath)throw Error(indexes.length?'Multiple launch pages found. Put the main index.html at the ZIP root.':'The ZIP must contain an index.html launch page.');
 return {zip,entryPath};
}
async function html5Document(file:File){
 const {zip,entryPath}=await html5Archive(file);
 const html=await zip.file(entryPath)!.async('string');
 if(!html.trim())throw Error('The HTML5 launch page is empty.');
 if(html.length>8*1024*1024)throw Error('The HTML5 launch page exceeds 8 MB.');
 // A template is inert: uploaded scripts and resources are not executed in the LMS.
 const template=document.createElement('template');
 template.innerHTML=html;
 const root='https://html5-package.invalid/';
 const mime:Record<string,string>={js:'text/javascript',mjs:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',ico:'image/x-icon',mp4:'video/mp4',webm:'video/webm',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf'};
 const cached=new Map<string,string>();
 function localPath(value:string,from:string){
  const ref=value.trim();
  if(!ref||ref.startsWith('#')||/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref))return '';
  const resolved=new URL(ref,new URL(from.split('/').map(encodeURIComponent).join('/'),root));
  if(resolved.origin!==new URL(root).origin)return '';
  return decodeURIComponent(resolved.pathname.slice(1));
 }
 async function asset(value:string,from:string):Promise<string>{
  const path=localPath(value,from);
  if(!path)return value;
  const ext=path.split('.').pop()?.toLowerCase()||'';
  if(!mime[ext])throw Error('Unsupported packaged resource: '+path);
  const existing=cached.get(path);if(existing)return existing;
  const entry=zip.file(path);if(!entry)throw Error('Missing packaged resource: '+path);
  const data=ext==='css'?'data:text/css;charset=utf-8,'+encodeURIComponent(await rewriteCss(await entry.async('string'),path)):'data:'+mime[ext]+';base64,'+await entry.async('base64');
  cached.set(path,data);return data;
 }
 async function rewriteCss(css:string,from:string){
  const pattern=/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi;
  let result='',end=0;
  for(const match of css.matchAll(pattern)){
   const value=(match[1]??match[2]??match[3]??'').trim();
   const path=localPath(value,from);
   if(!path)continue;
   // CSS-to-CSS imports need a real package server; do not follow recursively.
   if(/\.css$/i.test(path))throw Error('Nested CSS imports need a hosted HTML5 package.');
   result+=css.slice(end,match.index)+'url("'+await asset(value,from)+'")';
   end=match.index!+match[0].length;
  }
  return result+css.slice(end);
 }
 let rewritten=false;
 for(const element of Array.from(template.content.querySelectorAll('base,meta[http-equiv]'))){
  if(element.tagName==='BASE'||/^refresh$/i.test(element.getAttribute('http-equiv')||'')){element.remove();rewritten=true;}
 }
 const refs:[string,string][]=[['script[src]','src'],['link[rel~="stylesheet"][href]','href'],['img[src]','src'],['input[type="image"][src]','src'],['source[src]','src'],['audio[src]','src'],['video[src]','src'],['video[poster]','poster']];
 for(const [selector,attribute] of refs){
  for(const element of Array.from(template.content.querySelectorAll(selector))){
   const original=element.getAttribute(attribute)||'';
   const replacement=await asset(original,entryPath);
   if(replacement!==original){element.setAttribute(attribute,replacement);rewritten=true;}
  }
 }
 for(const style of Array.from(template.content.querySelectorAll('style'))){
  const original=style.textContent||'',replacement=await rewriteCss(original,entryPath);
  if(replacement!==original){style.textContent=replacement;rewritten=true;}
 }
 for(const element of Array.from(template.content.querySelectorAll('[style]'))){
  const original=element.getAttribute('style')||'',replacement=await rewriteCss(original,entryPath);
  if(replacement!==original){element.setAttribute('style',replacement);rewritten=true;}
 }
 // Restrict package access to local inline/data resources. The opaque-origin sandbox
 // also prevents access to LMS cookies, storage and parent DOM.
 const policy="default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; media-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
 const guard='<meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer">';
 // Preserve the original document (including body attributes) for standalone packages.
 const raw=rewritten?template.innerHTML:html.replace(/^\s*<!doctype[^>]*>/i,'');
 return '<!doctype html>'+guard+raw;
}
function Html5Review({file,title}:{file:File;title:string}){
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState('');
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);
  void html5Document(file).then(value=>{if(active)H(value)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to read the HTML5 ZIP.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file]);
 return <div className={s.html5Review}>
  {busy?<p role="status">Preparing interactive HTML5 content…</p>:error?<p className={s.formatError} role="alert">{error}</p>:html?<iframe title={title||'Interactive HTML5 preview'} className={s.html5Frame} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={html}/>:null}
  {downloadUrl&&<a className={s.documentDownload} href={downloadUrl} download={file.name}>Download file</a>}
 </div>;
}

// Simulation only: reuse the isolated HTML5 package loader without changing the HTML5 viewer.
async function simulationDocument(file:File){
 try{return await html5Document(file)}
 catch(err){throw Error(err instanceof Error?err.message.replace(/HTML5/gi,'Simulation'):'Unable to open the Simulation ZIP.')}
}
function SimulationReview({file,title}:{file:File;title:string}){
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState(''),[run,R]=useState(0);
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);R(0);
  void simulationDocument(file).then(document=>{if(active)H(document)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to open the Simulation ZIP.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file]);
 return <div className={s.simulationReview}>
  {busy?<p role="status">Preparing simulation…</p>:error?<p className={s.formatError} role="alert">{error}</p>:html?<iframe key={run} title={title||'Simulation preview'} className={s.simulationFrame} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={html}/>:null}
  <div className={s.simulationActions}>
   {downloadUrl&&<a className={s.documentDownload} href={downloadUrl} download={file.name}>Download file</a>}
   {!busy&&!error&&html&&<button type="button" onClick={()=>R(value=>value+1)}>Restart Simulation</button>}
  </div>
 </div>;
}

// Immersive formats only. Existing Interactive HTML5, Simulation and SCORM players are unchanged.
const immersiveZipType=(type:string)=>type==='WebXR Module'||type==='VR Simulation';
const immersiveModelType=(type:string)=>type==='AR Overlay'||type==='3D Learning Asset';
const immersiveType=(type:string)=>immersiveZipType(type)||immersiveModelType(type);

async function immersivePackageDocument(file:File,type:string){
 try{return await html5Document(file)}
 catch(err){throw Error(err instanceof Error?err.message.replace(/HTML5/gi,type):'Unable to open the immersive ZIP.')}
}

async function validateImmersiveModel(file:File,type:string){
 if(!file.size||file.size>20*1024*1024)throw Error('Choose a non-empty model file up to 20 MB.');
 const ext=file.name.split('.').pop()?.toLowerCase()||'';
 if(!['glb','gltf','usdz'].includes(ext)||(type==='AR Overlay'&&ext==='gltf'))throw Error('Choose a supported model file for '+type+'.');
 if(ext==='usdz'){
  const zip=await openArchive(file);
  const entries=Object.values(zip.files).filter(entry=>!entry.dir);
  if(!entries.length||entries.length>1000||!entries.some(entry=>/\.(usd|usda|usdc)$/i.test(entry.name)))throw Error('USDZ must contain a USD scene.');
  let total=0;
  for(const entry of entries){
   const size=(entry as unknown as {_data?:{uncompressedSize?:number}})._data?.uncompressedSize;
   if(typeof size!=='number'||!Number.isSafeInteger(size)||size<0)throw Error('Unable to validate USDZ package size.');
   total+=size;if(total>48*1024*1024)throw Error('Expanded USDZ exceeds 48 MB.');
  }
  return ext;
 }
 let json:unknown;
 try{
  if(ext==='glb'){
   const bytes=await file.arrayBuffer();
   if(bytes.byteLength<20)throw Error();
   const v=new DataView(bytes);
   const size=v.getUint32(12,true);
   if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength||v.getUint32(16,true)!==0x4e4f534a||!size||size>bytes.byteLength-20)throw Error();
   json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size)).trim());
  }else json=JSON.parse(await file.text());
 }catch{throw Error('Invalid model. Upload a valid glTF 2.0 (.glb or .gltf) file.')}
 const model=json as {asset?:{version?:string};scenes?:unknown[];nodes?:unknown[];buffers?:{uri?:string}[];images?:{uri?:string}[]}|null;
 if(!model||model.asset?.version!=='2.0'||!Array.isArray(model.scenes)||!model.scenes.length||!Array.isArray(model.nodes))throw Error('The model must contain a valid glTF 2.0 scene.');
 for(const items of [model.buffers,model.images]){
  if(items!==undefined&&!Array.isArray(items))throw Error('Invalid model resources.');
  for(const resource of items||[]){
   if(!resource||typeof resource!=='object')throw Error('Invalid model resource.');
   if(resource.uri!==undefined&&(typeof resource.uri!=='string'||!/^data:/i.test(resource.uri)))throw Error('Use a self-contained GLB or embed all buffers and textures into the glTF. External model files are not loaded.');
  }
 }
 return ext;
}

function ImmersivePackageReview({file,title,type}:{file:File;title:string;type:string}){
 const [html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(true),[downloadUrl,D]=useState(''),[run,R]=useState(0);
 const frame=useRef<HTMLIFrameElement>(null);
 useEffect(()=>{
  let active=true;const url=URL.createObjectURL(file);
  H('');E('');B(true);D(url);R(0);
  void immersivePackageDocument(file,type).then(value=>{if(active)H(value)}).catch(err=>{if(active)E(err instanceof Error?err.message:'Unable to open this immersive package.')}).finally(()=>{if(active)B(false)});
  return()=>{active=false;URL.revokeObjectURL(url)};
 },[file,type]);
 const full=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(frame.current?.requestFullscreen)await frame.current.requestFullscreen();else E('Fullscreen is unavailable in this browser.');}catch{E('Fullscreen was blocked by this browser.')}};
 return <div className={s.immersiveReview}>
  <small className={s.immersiveHint}>Explore this experience on your screen. A supported XR device, browser, secure context and browser permission are required for headset mode.</small>
  {busy?<p role="status">Preparing {type}…</p>:null}
  {error&&<p className={s.formatError} role="alert">{error}</p>}
  {html&&!busy&&<iframe ref={frame} key={run} className={s.immersiveFrame} title={title||type} sandbox="allow-scripts allow-pointer-lock" allow="xr-spatial-tracking *; fullscreen *" allowFullScreen referrerPolicy="no-referrer" srcDoc={html}/>}
  <div className={s.immersiveActions}>
   {downloadUrl&&<a className={s.documentDownload} href={downloadUrl} download={file.name}>Download ZIP</a>}
   {html&&!busy&&<><button type="button" onClick={()=>R(value=>value+1)}>Restart Experience</button><button type="button" onClick={()=>void full()}>Full Screen</button></>}
  </div>
 </div>;
}

type ImmersiveViewerElement=HTMLElement&{cameraOrbit:string;cameraTarget:string;fieldOfView:string;autoRotate:boolean;canActivateAR:boolean;activateAR:()=>Promise<void>;jumpCameraToGoal?:()=>void};
function ImmersiveModelReview({file,title,type}:{file:File;title:string;type:string}){
 const host=useRef<HTMLDivElement>(null),viewer=useRef<ImmersiveViewerElement|null>(null);
 const [url,U]=useState(''),[extension,X]=useState(''),[busy,B]=useState(true),[error,E]=useState(''),[arAvailable,A]=useState(false),[quickLook,Q]=useState(false),[status,S]=useState(''),[rotate,R]=useState(false);
 const ar=type==='AR Overlay';
 useEffect(()=>{
  let active=true,objectUrl='',element:ImmersiveViewerElement|null=null,timer:ReturnType<typeof setTimeout>|undefined,arProbe:ReturnType<typeof setInterval>|undefined;
  const jobs=host.current;B(true);E('');U('');X('');A(false);Q(false);S('');R(false);viewer.current=null;
  const ready=async()=>{
   try{
    const ext=await validateImmersiveModel(file,type);if(!active)return;
    objectUrl=URL.createObjectURL(new Blob([file],{type:ext==='usdz'?'model/vnd.usdz+zip':ext==='gltf'?'model/gltf+json':'model/gltf-binary'}));U(objectUrl);X(ext);
    if(ext==='usdz'){
     let supported=false;try{supported=document.createElement('a').relList.supports('ar')}catch{}
     Q(supported);B(false);return;
    }
    await import('@google/model-viewer');
    await customElements.whenDefined('model-viewer');if(!active||!jobs)return;
    element=document.createElement('model-viewer') as ImmersiveViewerElement;
    viewer.current=element;
    element.className=s.immersiveModel;
    element.setAttribute('alt',title||file.name);
    element.setAttribute('camera-controls','');
    element.setAttribute('touch-action','pan-y');
    element.setAttribute('shadow-intensity','0.8');
    element.setAttribute('exposure','1');
    element.setAttribute('camera-orbit','auto auto auto');
    if(ar){element.setAttribute('ar','');element.setAttribute('ar-modes','webxr quick-look');}
    const loaded=()=>{if(!active||!element)return;clearTimeout(timer);E('');B(false);A(Boolean(ar&&element.canActivateAR));};
    const failed=()=>{if(!active)return;clearTimeout(timer);B(false);E('Unable to render this 3D model. Check its format and browser WebGL support.');};
    const arStatus=(event:Event)=>{if(!active||!element)return;const value=(event as CustomEvent<{status?:string}>).detail?.status;A(Boolean(ar&&element.canActivateAR));if(value==='failed')S('AR could not start on this device. You can still inspect the 3D model.');else if(value==='session-started')S('Move your device slowly to find a surface.');else if(value==='object-placed')S('Object placed.');else if(value==='not-presenting')S('');};
    element.addEventListener('load',loaded);element.addEventListener('error',failed);element.addEventListener('ar-status',arStatus);
    jobs.replaceChildren(element);element.setAttribute('src',objectUrl);if(ar)arProbe=setInterval(()=>{if(active&&element)A(Boolean(element.canActivateAR))},600);
    timer=setTimeout(()=>{if(active){B(false);E('Model loading timed out. Try a smaller self-contained model.')}},45000);
   }catch(err){if(active){B(false);E(err instanceof Error?err.message:'Unable to prepare the model viewer.');}}
  };
  void ready();
  return()=>{active=false;clearTimeout(timer);clearInterval(arProbe);if(element){element.removeAttribute('src');element.remove();}if(viewer.current===element)viewer.current=null;if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[file,type,title,ar]);
 const reset=()=>{const v=viewer.current;if(!v)return;v.cameraOrbit='auto auto auto';v.cameraTarget='auto auto auto';v.fieldOfView='auto';v.jumpCameraToGoal?.();v.autoRotate=false;R(false);};
 const spin=()=>{const v=viewer.current;if(!v)return;v.autoRotate=!v.autoRotate;R(v.autoRotate);};
 const launch=()=>{const v=viewer.current;if(!v?.canActivateAR){S('AR is unavailable on this device or browser.');return;}S('Starting AR…');void v.activateAR().catch(()=>S('AR could not start. Check browser permissions and device support.'));};
 return <div className={s.immersiveReview}>
  {busy&&<p role="status">Preparing {type}…</p>}
  {error&&<p role="alert" className={s.formatError}>{error}</p>}
  <div ref={host} className={s.immersiveModelHost} hidden={extension==='usdz'||(!busy&&!!error)}/>
  {extension==='usdz'&&!busy&&!error&&<div className={s.immersiveNative}>
   <strong>USDZ model</strong><p>{file.name}</p>
   {quickLook?<><p>Open the uploaded model in Apple Quick Look. Native preview depends on your device accepting local USDZ files.</p><a className={s.immersiveQuickLook} rel="ar" href={url}><img alt="" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"/><span>Open in AR / Quick Look</span></a></>:<p>This browser does not support native USDZ viewing. Open the downloaded file on a compatible Apple device, or upload a GLB for an interactive browser preview.</p>}
  </div>}
  {extension&&extension!=='usdz'&&!busy&&!error&&<><small className={s.immersiveHint}>Drag to rotate · Scroll or pinch to zoom · Shift + drag to pan.</small>{ar&&<small className={s.immersiveHint}>{arAvailable?'Use View in AR to place the model on a real surface.':'AR requires a compatible device and browser. The 3D preview is available here.'}</small>}</>}
  {status&&<p role="status" className={s.immersiveHint}>{status}</p>}
  <div className={s.immersiveActions}>
    {url&&<a className={s.documentDownload} href={url} download={file.name}>Download model</a>}
    {extension&&extension!=='usdz'&&!busy&&!error&&<><button type="button" onClick={reset}>Reset View</button><button type="button" aria-pressed={rotate} onClick={spin}>{rotate?'Stop Rotation':'Auto Rotate'}</button>{ar&&<button type="button" disabled={!arAvailable} onClick={launch}>View in AR</button>}</>}
  </div>
 </div>;
}

// Interactive Video only. Interactions are stored in the existing Topic.config JSON.
type VideoInteractionKind='mcq'|'trueFalse'|'hotspot'|'information';
type VideoInteraction={id:string;at:number;kind:VideoInteractionKind;prompt:string;options:string[];correct:number;feedback:string;x:number;y:number};
type VideoInteractionDraft=Omit<VideoInteraction,'at'>&{at:string};
const videoInteractionKinds:{value:VideoInteractionKind;label:string}[]=[{value:'mcq',label:'Multiple Choice'},{value:'trueFalse',label:'True / False'},{value:'hotspot',label:'Clickable Hotspot'},{value:'information',label:'Information Overlay'}];
const videoInteractionLabel=(kind:VideoInteractionKind)=>videoInteractionKinds.find(item=>item.value===kind)?.label||'Interaction';
const videoTimestamp=(seconds:number)=>{const tenths=Math.max(0,Math.round(seconds*10));const value=Math.floor(tenths/10);return Math.floor(value/60).toString().padStart(2,'0')+':'+(value%60).toString().padStart(2,'0')+(tenths%10?'.'+(tenths%10):'')};
const isVideoQuestion=(kind:VideoInteractionKind)=>kind==='mcq'||kind==='trueFalse';
function videoConfigObject(config:string):Record<string,unknown>{
 try{const parsed=JSON.parse(config||'{}');return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{}}catch{return {}}
}
function readVideoInteractions(config:string):VideoInteraction[]{
 const section=videoConfigObject(config).interactiveVideo;
 if(!section||typeof section!=='object')return [];
 const raw=(section as {interactions?:unknown}).interactions;
 if(!Array.isArray(raw))return [];
 const seen=new Set<string>();
 return raw.filter((item:unknown):item is VideoInteraction=>{
  if(!item||typeof item!=='object')return false;
  const q=item as VideoInteraction;
  if(typeof q.id!=='string'||!q.id||seen.has(q.id)||typeof q.at!=='number'||!Number.isFinite(q.at)||q.at<0||!videoInteractionKinds.some(k=>k.value===q.kind)||typeof q.prompt!=='string'||!q.prompt.trim()||typeof q.feedback!=='string'||!Array.isArray(q.options)||!q.options.every(v=>typeof v==='string')||!Number.isInteger(q.correct)||!Number.isFinite(q.x)||!Number.isFinite(q.y)||q.x<5||q.x>95||q.y<5||q.y>95)return false;
  if(isVideoQuestion(q.kind)&&(q.options.length<2||q.options.length>(q.kind==='mcq'?6:2)||q.options.some(v=>!v.trim())||q.correct<0||q.correct>=q.options.length))return false;
  if(q.kind==='trueFalse'&&(q.options[0]!=='True'||q.options[1]!=='False'))return false;
  seen.add(q.id);return true;
 }).sort((a,b)=>a.at-b.at);
}
function videoInteractionsConfig(config:string,interactions:VideoInteraction[]):string{
 return JSON.stringify({...videoConfigObject(config),interactiveVideo:{version:1,interactions:[...interactions].sort((a,b)=>a.at-b.at)}});
}
function freshVideoInteraction(at:number,kind:VideoInteractionKind='mcq'):VideoInteractionDraft{
 return {id:'',at:String(Math.floor(Math.max(0,at)*10)/10),kind,prompt:'',options:kind==='trueFalse'?['True','False']:kind==='mcq'?['','','','']:[],correct:-1,feedback:'',x:50,y:50};
}
function validateVideoInteraction(item:VideoInteractionDraft,duration:number,others:VideoInteraction[]):string{
 const at=Number(item.at);
 if(!Number.isFinite(duration)||duration<=0)return 'Wait for the video to finish loading.';
 if(!item.at.trim()||!Number.isFinite(at)||at<0||at>=duration)return 'Enter a timestamp before the end of the video.';
 if(Math.abs(at*10-Math.round(at*10))>0.00001)return 'Use a timestamp with up to one decimal place.';
 if(others.some(q=>q.id!==item.id&&Math.abs(q.at-at)<0.05))return 'An interaction already exists at this timestamp. Choose another time.';
 if(!item.prompt.trim()||item.prompt.trim().length>250)return 'Enter a question or instruction (maximum 250 characters).';
 if(item.feedback.length>250)return 'Feedback must be within 250 characters.';
 if(isVideoQuestion(item.kind)){
  if(item.options.length<2||item.options.length>6||item.options.some(v=>!v.trim()||v.trim().length>120))return 'Enter all answer options (maximum 120 characters each).';
  if(new Set(item.options.map(v=>v.trim().toLowerCase())).size!==item.options.length)return 'Answer options must be different.';
  if(!Number.isInteger(item.correct)||item.correct<0||item.correct>=item.options.length)return 'Select the correct answer.';
 }
 if(item.kind==='hotspot'&&(!Number.isFinite(item.x)||!Number.isFinite(item.y)||item.x<5||item.x>95||item.y<5||item.y>95))return 'Hotspot position must be between 5% and 95%.';
 return '';
}
function nextVideoInteraction(interactions:VideoInteraction[],completed:Set<string>,time:number){
 return interactions.find(item=>!completed.has(item.id)&&item.at<=time+0.025);
}
function VideoInteractionAuthor({url,items,onChange,onPendingChange}:{url:string;items:VideoInteraction[];onChange:(items:VideoInteraction[])=>boolean;onPendingChange:(pending:boolean)=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const [duration,D]=useState(0),[time,T]=useState(0),[draft,Q]=useState<VideoInteractionDraft|null>(null),[error,E]=useState(''),[status,S]=useState(''),[mediaError,M]=useState('');
 useEffect(()=>{onPendingChange(draft!==null)},[draft,onPendingChange]);
 const update=(patch:Partial<VideoInteractionDraft>)=>{Q(old=>old?{...old,...patch}:old);E('');S('')};
 const start=()=>{const current=video.current;if(!current||!duration)return;if(draft&&!confirm('Discard the unsaved interaction?'))return;current.pause();Q(freshVideoInteraction(Math.min(current.currentTime,Math.max(0,duration-0.1))));E('');S('')};
 const changeKind=(kind:VideoInteractionKind)=>{if(!draft)return;const defaults=freshVideoInteraction(Number(draft.at)||0,kind);update({kind,options:defaults.options,correct:-1})};
 const seek=(at:number)=>{if(video.current&&Number.isFinite(duration)&&duration>0){video.current.pause();video.current.currentTime=Math.min(Math.max(0,at),duration);T(video.current.currentTime)}};
 const edit=(item:VideoInteraction)=>{if(draft&&!confirm('Discard the unsaved interaction?'))return;seek(item.at);Q({...item,at:String(item.at),options:[...item.options]});E('');S('')};
 const saveInteraction=()=>{
  if(!draft)return;
  const error=validateVideoInteraction(draft,duration,items);if(error){E(error);return}
  const item:VideoInteraction={...draft,at:Math.round(Number(draft.at)*10)/10,id:draft.id||id(),prompt:draft.prompt.trim(),feedback:draft.feedback.trim(),options:draft.options.map(v=>v.trim())};
  const next=[...items.filter(q=>q.id!==item.id),item].sort((a,b)=>a.at-b.at);
  if(!onChange(next)){E('Unable to update this course draft.');return}
  Q(null);E('');S('Interaction saved to the course draft. Use Save as Draft to persist your changes.');
 };
 const remove=(item:VideoInteraction)=>{if(!confirm('Remove this video interaction?'))return;if(onChange(items.filter(q=>q.id!==item.id))){if(draft?.id===item.id)Q(null);E('');S('Interaction removed from the course draft.')}else E('Unable to update this course draft.')};
 return <div className={s.ivAuthor}>
  <div className={s.ivAuthorMedia}>
   <div className={s.ivStage}>
    <video ref={video} src={url} controls playsInline preload="metadata" onLoadedMetadata={e=>{const value=e.currentTarget.duration;D(Number.isFinite(value)?value:0);M('')}} onDurationChange={e=>{const value=e.currentTarget.duration;D(Number.isFinite(value)?value:0)}} onTimeUpdate={e=>T(e.currentTarget.currentTime)} onError={()=>{M('Unable to play this video. Replace the file with a supported MP4 or WebM.');D(0)}}/>
    {draft?.kind==='hotspot'&&<span className={s.ivHotspotMarker} style={{left:draft.x+'%',top:draft.y+'%'}} aria-label="Hotspot preview">+</span>}
   </div>
   {mediaError&&<p className={s.formatError} role="alert">{mediaError}</p>}
   <div className={s.ivRow}><span>{videoTimestamp(time)} / {videoTimestamp(duration)}</span><button type="button" disabled={!duration} onClick={start}>＋ Add Interaction</button></div>
   <div className={s.ivList}>
    <strong>Saved interactions ({items.length})</strong>
    {!items.length&&<small>Seek to a timestamp and select Add Interaction.</small>}
    {items.map(item=><div className={s.ivItem} key={item.id}><button type="button" className={s.ivTimeButton} onClick={()=>seek(item.at)}>{videoTimestamp(item.at)}</button><div className={s.ivItemTitle}><strong>{item.prompt}</strong><small>{videoInteractionLabel(item.kind)}{duration>0&&item.at>=duration?' · Outside video duration':''}</small></div><div className={s.ivItemActions}><button type="button" onClick={()=>edit(item)}>Edit</button><button type="button" onClick={()=>remove(item)}>Remove</button></div></div>)}
   </div>
  </div>
  <section className={s.ivEditor} aria-label="Video interaction editor">
   {!draft?<><h3>Video interactions</h3><p>Choose a timestamp to add a question, a clickable hotspot or an information message. Playback will pause at each saved interaction.</p><button type="button" disabled={!duration} onClick={start}>Add Interaction</button></>:<>
    <h3>{draft.id?'Edit Interaction':'Add Interaction'}</h3>
    <div className={s.ivEditorGrid}>
     <label>Timestamp (seconds) *<input type="number" min={0} max={duration} step="0.1" value={draft.at} onChange={e=>update({at:e.target.value})}/></label>
     <button type="button" disabled={!duration} onClick={()=>update({at:String(Math.floor(Math.min(video.current?.currentTime||0,Math.max(0,duration-0.1))*10)/10)})}>Use Current Time</button>
    </div>
    <label>Interaction type *<Drop value={draft.kind} options={videoInteractionKinds} onChange={v=>changeKind(v as VideoInteractionKind)}/></label>
    <label>{isVideoQuestion(draft.kind)?'Question':draft.kind==='hotspot'?'Hotspot instruction':'Information message'} *<textarea rows={2} maxLength={250} value={draft.prompt} onChange={e=>update({prompt:e.target.value})}/></label>
    {isVideoQuestion(draft.kind)&&<div className={s.ivAnswers}>
     <strong>Answer options *</strong><small>Select the circle beside the correct answer.</small>
     {draft.options.map((option,index)=><div className={s.ivAnswerEdit} key={index}>
      <input type="radio" name="iv-correct" aria-label={'Mark option '+(index+1)+' correct'} checked={draft.correct===index} onChange={()=>update({correct:index})}/>
      {draft.kind==='mcq'?<input type="text" aria-label={'Option '+(index+1)} placeholder={'Option '+(index+1)} maxLength={120} value={option} onChange={e=>update({options:draft.options.map((v,i)=>i===index?e.target.value:v)})}/>:<span>{option}</span>}
      {draft.kind==='mcq'&&draft.options.length>2&&<button type="button" aria-label={'Remove option '+(index+1)} onClick={()=>update({options:draft.options.filter((_,i)=>i!==index),correct:draft.correct===index?-1:draft.correct>index?draft.correct-1:draft.correct})}>×</button>}
     </div>)}
     {draft.kind==='mcq'&&draft.options.length<6&&<button type="button" onClick={()=>update({options:[...draft.options,'']})}>＋ Add Option</button>}
    </div>}
    {draft.kind==='hotspot'&&<div className={s.ivHotspotFields}><label>Horizontal position (%)<input type="range" min={5} max={95} value={draft.x} onChange={e=>update({x:Number(e.target.value)})}/><small>{draft.x}%</small></label><label>Vertical position (%)<input type="range" min={5} max={95} value={draft.y} onChange={e=>update({y:Number(e.target.value)})}/><small>{draft.y}%</small></label><small>Use the sliders to place the clickable marker on the video preview.</small></div>}
    {draft.kind!=='information'&&<label>Feedback (optional)<textarea rows={2} maxLength={250} value={draft.feedback} onChange={e=>update({feedback:e.target.value})}/></label>}
    <div className={s.ivRow}><button type="button" onClick={()=>{Q(null);E('');S('')}}>Cancel</button><button type="button" className={s.primary} onClick={saveInteraction}>Save Interaction</button></div>
   </>}
   {error&&<p role="alert" className={s.formatError}>{error}</p>}{status&&<p role="status" className={s.success}>{status}</p>}
  </section>
 </div>;
}

function InteractiveVideoPlayer({url,items}:{url:string;items:VideoInteraction[]}){
 const video=useRef<HTMLVideoElement>(null),activeRef=useRef<VideoInteraction|null>(null),done=useRef<Set<string>>(new Set());
 const stage=useRef<HTMLDivElement>(null);
 const [active,A]=useState<VideoInteraction|null>(null),[choice,C]=useState<number|null>(null),[submitted,S]=useState(false),[count,N]=useState(0),[ended,End]=useState(false),[duration,D]=useState(0),[mediaError,M]=useState('');
 const [fullscreen,FS]=useState(false);
 useEffect(()=>{const changed=()=>FS(document.fullscreenElement===stage.current);document.addEventListener('fullscreenchange',changed);return()=>document.removeEventListener('fullscreenchange',changed)},[]);
 const correct=!!active&&(!isVideoQuestion(active.kind)||choice===active.correct);
 const gate=(element:HTMLVideoElement)=>{
  const waiting=activeRef.current;
  if(waiting){element.pause();if(Math.abs(element.currentTime-waiting.at)>0.08)element.currentTime=waiting.at;return true}
  const next=nextVideoInteraction(items.filter(item=>!Number.isFinite(element.duration)||item.at<element.duration),done.current,element.currentTime);
  if(!next)return false;
  activeRef.current=next;element.pause();if(Math.abs(element.currentTime-next.at)>0.025)element.currentTime=next.at;
  A(next);C(null);S(false);End(false);return true;
 };
 const play=()=>{const element=video.current;if(element){void element.play().catch(()=>{ /* Native play control remains available. */ })}};
 const finish=()=>{
  const waiting=activeRef.current;if(!waiting)return;
  done.current.add(waiting.id);N(done.current.size);activeRef.current=null;A(null);C(null);S(false);play();
 };
 const restart=()=>{const element=video.current;if(!element)return;element.pause();done.current=new Set();activeRef.current=null;A(null);C(null);S(false);N(0);End(false);element.currentTime=0;play()};
 const metadata=(element:HTMLVideoElement)=>{const seconds=element.duration;D(Number.isFinite(seconds)?seconds:0);M('')};
 const outside=duration>0&&items.some(item=>item.at>=duration);
 return <div className={s.ivPlayer} ref={stage}>
  <div className={s.ivRow}><strong>{count} / {items.length} interactions completed</strong><div className={s.ivItemActions}><button type="button" disabled={!duration} onClick={restart}>Restart Video</button>{typeof document!=='undefined'&&document.fullscreenEnabled&&<button type="button" onClick={()=>{if(document.fullscreenElement===stage.current)void document.exitFullscreen().catch(()=>{});else if(stage.current?.requestFullscreen)void stage.current.requestFullscreen().catch(()=>{})}}>{fullscreen?'Exit Fullscreen':'Fullscreen'}</button>}</div></div>
  {!items.length&&<p className={s.ivHint}>No interactions have been added. Switch to Interactions to author a clickable activity.</p>}
  {outside&&<p className={s.formatError} role="alert">One or more timestamps are outside this video. Edit them before testing completion.</p>}
  <div className={s.ivStage}>
   <video ref={video} src={url} controls={!active} controlsList="nofullscreen" disablePictureInPicture playsInline preload="metadata" onLoadedMetadata={e=>metadata(e.currentTarget)} onDurationChange={e=>metadata(e.currentTarget)} onPlay={e=>{End(false);gate(e.currentTarget)}} onTimeUpdate={e=>gate(e.currentTarget)} onSeeking={e=>gate(e.currentTarget)} onEnded={e=>{if(!gate(e.currentTarget))End(true)}} onError={()=>M('Unable to play this video. Replace the file with a supported MP4 or WebM.')}/>
   {active?.kind==='hotspot'&&!submitted&&<button type="button" className={s.ivHotspotMarker} style={{left:active.x+'%',top:active.y+'%'}} aria-label="Activate hotspot" onClick={()=>S(true)}>+</button>}
  </div>
  {mediaError&&<p className={s.formatError} role="alert">{mediaError}</p>}
  {active&&<section className={s.ivInteractionPanel} aria-label={videoInteractionLabel(active.kind)}>
   <small>Video paused · {videoTimestamp(active.at)} · {videoInteractionLabel(active.kind)}</small>
   <h3>{active.prompt}</h3>
   {isVideoQuestion(active.kind)&&<>
    <div className={s.ivAnswers}>{active.options.map((option,index)=><button type="button" aria-pressed={choice===index} disabled={submitted} key={index} className={s.ivAnswerChoice} onClick={()=>{C(index)}}><span className={s.ivAnswerDot} aria-hidden="true"/>{option}</button>)}</div>
    {!submitted?<button type="button" className={s.primary} disabled={choice===null} onClick={()=>S(true)}>Submit Answer</button>:<>
     <p role="status" className={correct?s.success:s.formatError}>{correct?(active.feedback||'Correct! You can continue.'):'Incorrect. Please try again.'}</p>
     {correct?<button type="button" onClick={finish}>Continue Video</button>:<button type="button" onClick={()=>{S(false);C(null)}}>Try Again</button>}
    </>}
   </>}
   {active.kind==='information'&&<button type="button" onClick={finish}>Continue Video</button>}
   {active.kind==='hotspot'&&(!submitted?<p>Click the marked hotspot on the video.</p>:<><p role="status" className={s.success}>{active.feedback||'Hotspot activated.'}</p><button type="button" onClick={finish}>Continue Video</button></>)}
  </section>}
  {ended&&!active&&<p role="status" className={count===items.length?s.success:s.formatError}>{count===items.length?'Video completed. All interactions completed.':'Video ended. Some interactions remain incomplete. Review their timestamps.'}</p>}
 </div>;
}
function InteractiveVideoReview({file,config,initialMode,onChange}:{file:File;config:string;initialMode:'author'|'preview';onChange:(items:VideoInteraction[])=>boolean}){
 const [url,U]=useState(''),[mode,M]=useState(initialMode),[pending,P]=useState(false);
 const switchMode=(next:'author'|'preview')=>{if(next===mode)return;if(pending&&!confirm('Discard the unsaved interaction before switching modes?'))return;P(false);M(next)};
 const items=readVideoInteractions(config);
 useEffect(()=>{const value=URL.createObjectURL(file);U(value);return()=>URL.revokeObjectURL(value)},[file]);
 return <div className={s.ivReview}>
  <div className={s.ivTabs} role="group" aria-label="Interactive video mode"><button type="button" aria-pressed={mode==='author'} onClick={()=>switchMode('author')}>Interactions</button><button type="button" aria-pressed={mode==='preview'} onClick={()=>switchMode('preview')}>Preview as Learner</button></div>
  {!url?<p role="status">Preparing video…</p>:mode==='author'?<VideoInteractionAuthor url={url} items={items} onChange={onChange} onPendingChange={P}/>:<InteractiveVideoPlayer url={url} items={items}/>}
  {url&&<a className={s.documentDownload} href={url} download={file.name}>Download video</a>}
 </div>;
}

function UploadedPreview({file,onSave}:{file:File;onSave:(file:File)=>void}){
 const [editing,SE]=useState(false);const [url,U]=useState(''),[text,T]=useState(''),[pages,P]=useState<string[]>([]),[page,Q]=useState(0),[error,E]=useState(''),[busy,B]=useState(false);
 const ext=file.name.split('.').pop()?.toLowerCase()||'';
 const plain=['txt','csv','md','json','xml','vtt','srt','log'].includes(ext);
 const office=['odt','odp','ods'].includes(ext);
 useEffect(()=>{const audioMime:Record<string,string>={mp3:'audio/mpeg',wav:'audio/wav',m4a:'audio/mp4',aac:'audio/aac',flac:'audio/flac',oga:'audio/ogg',opus:'audio/ogg'};const playable=audioMime[ext]&&(!file.type||file.type==='application/octet-stream')?new Blob([file],{type:audioMime[ext]}):file;const u=URL.createObjectURL(playable);U(u);T('');P([]);Q(0);E('');B(plain||office);let active=true;
 const read=async()=>{try{if(plain){const value=await file.slice(0,200000).text();if(active)T(value)}else if(office){const {default:JSZip}=await import('jszip');const zip=await JSZip.loadAsync(file);const names=Object.keys(zip.files);const paths=ext==='pptx'?names.filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})):ext==='docx'?['word/document.xml']:ext==='xlsx'?names.filter(n=>/^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})):['content.xml'];const parser=new DOMParser();const shared=zip.file('xl/sharedStrings.xml');const strings=shared?Array.from(parser.parseFromString(await shared.async('string'),'application/xml').getElementsByTagName('si')).map(n=>n.textContent||''):[];const result:string[]=[];for(const path of paths.slice(0,200)){const entry=zip.file(path);if(!entry)continue;const xml=parser.parseFromString(await entry.async('string'),'application/xml');if(xml.getElementsByTagName('parsererror').length)throw Error('Invalid document');if(ext==='xlsx'){result.push(Array.from(xml.getElementsByTagName('row')).map(row=>Array.from(row.getElementsByTagName('c')).map(c=>{const v=c.getElementsByTagName('v')[0]?.textContent||'';return c.getAttribute('t')==='s'?strings[Number(v)]||'':c.getAttribute('t')==='inlineStr'?c.getElementsByTagName('is')[0]?.textContent||'':v}).join(' | ')).join('\n'))}else{const paragraphs=Array.from(xml.getElementsByTagName('*')).filter(n=>n.localName==='p'||n.localName==='h');result.push(paragraphs.map(n=>n.textContent||'').join('\n')||'No extractable text on this page.')}}if(active)P(result.length?result:['No readable content found.']);}}catch{if(active)E('Unable to read this file. Download the original or replace it.')}finally{if(active)B(false)}};void read();return()=>{active=false;URL.revokeObjectURL(u)}},[file,plain,office,ext]);
 if(!url)return <p>Opening file…</p>;
 return <div className={s.uploadPreview}>{error?<p role="alert">{error}</p>:busy?<p role="status">Preparing preview…</p>:ext==='pptx'?<PowerPointReview key={file.name} file={file}/>:ext==='xlsx'||ext==='csv'&&!editing?<SpreadsheetReview key={file.name} file={file}/>:ext==='docx'?<WordReview file={file}/>:ext==='pdf'?<iframe className={s.documentFrame} src={`${url}#toolbar=0&navpanes=0&scrollbar=1`} title={file.name}/>:['png','jpg','jpeg','gif','webp','bmp','avif'].includes(ext)?<img src={url} alt={file.name}/>:['mp4','webm','ogg','mov','m4v'].includes(ext)?<video controls src={url}/>:['mp3','wav','m4a','aac','flac','oga','opus'].includes(ext)?<AudioReview source={url} title={file.name}/>:plain?<pre>{text}{file.size>200000?'\nPreview truncated. Download for full content.':''}</pre>:office?<><p>Text preview — original layout, images and animations are not rendered.</p><div className={s.row}><button type="button" disabled={page===0} onClick={()=>Q(v=>v-1)}>← Previous</button><span>{ext==='pptx'?'Slide':ext==='xlsx'?'Sheet':'Section'} {page+1} of {pages.length}</span><button type="button" disabled={page>=pages.length-1} onClick={()=>Q(v=>v+1)}>Next →</button></div><pre style={{background:'#fff',color:'#2F3547',padding:24,minHeight:240,whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{pages[page]}</pre></>:<p>Interactive preview is not available for this format. A compatible runtime is required.</p>}{plain&&file.size<=200000&&!busy&&!error&&<>{editing?<><textarea aria-label="Edit learning content" value={text} onChange={e=>T(e.target.value)} rows={12} style={{width:'100%'}}/><button type="button" onClick={()=>{onSave(new File([text],file.name,{type:file.type}));SE(false)}}>Save changes</button><button type="button" onClick={()=>{SE(false);void file.text().then(T)}}>Cancel edit</button></>:<button type="button" onClick={()=>SE(true)}>Edit text</button>}</>}<a className={s.documentDownload} href={url} download={file.name}>Download file</a></div>
}
type MetadataOrders=Record<string,string[]>;
type MetadataElement=ReactElement<{className?:string;children?:ReactNode}>;
function metadataElements(children:ReactNode):MetadataElement[]{
 const result:MetadataElement[]=[];
 Children.forEach(children,child=>{
  if(!isValidElement<{className?:string;children?:ReactNode}>(child))return;
  if(child.type===Fragment)result.push(...metadataElements(child.props.children));
  else if(child.key!==null)result.push(child);
 });
 return result;
}
function metadataKeys(defaults:string[],saved:string[]=[]):string[]{
 const visible=new Set(defaults),result=[...new Set(saved.filter(k=>visible.has(k)))];
 for(let i=0;i<defaults.length;i++){
  const key=defaults[i];if(result.includes(key))continue;
  const next=defaults.slice(i+1).find(k=>result.includes(k));
  result.splice(next?result.indexOf(next):result.length,0,key);
 }
 return result;
}
function mergeMetadataKeys(previous:string[],nextVisible:string[]):string[]{
 const visible=new Set(nextVisible);let i=0;
 const next=[...new Set(previous)].map(k=>visible.has(k)?nextVisible[i++]:k);
 return [...new Set([...next,...nextVisible.slice(i)])];
}
function readMetadataOrders(key:string):MetadataOrders{
 try{
  const value:unknown=JSON.parse(localStorage.getItem(key)||'{}');
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  return Object.fromEntries(Object.entries(value).filter(([group,ids])=>['main','template','programme','lab','syllabus'].includes(group)&&Array.isArray(ids)&&ids.every(id=>typeof id==='string')).map(([group,ids])=>[group,[...new Set(ids as string[])]]));
 }catch{return {}}
}
function metadataLabelNode(node:MetadataElement):MetadataElement{
 const children=Children.toArray(node.props.children);
 if(node.type==='label'){
  if(typeof children[0]!=='string')return node;
  return cloneElement(node,{},<span key="metadata-label" className={s.metadataLabelText}>{children[0]}</span>,...children.slice(1));
 }
 if(node.type==='div')return cloneElement(node,{},children.map(child=>isValidElement<{className?:string;children?:ReactNode}>(child)&&child.type==='label'?metadataLabelNode(child):child));
 return node;
}
function metadataFieldName(node:MetadataElement):string{
 const children=Children.toArray(node.props.children);
 if(node.type==='label'&&typeof children[0]==='string')return children[0];
 const label=children.find(child=>isValidElement<{className?:string;children?:ReactNode}>(child)&&child.type==='label') as MetadataElement|undefined;
 return label?metadataFieldName(label):String(node.key);
}
function MetadataGrip(){
 return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"/></svg>;
}

// Official academic records are read from this institution's foundation store only.
// Digital-course edits never mutate the official curriculum, syllabus or subject record.
type PrescribedTopic = {id:string;name:string};
type PrescribedUnit = {id:string;name:string;hours:string;outcomes:string;resources:string;topics:PrescribedTopic[]};
type CourseSyllabus = {syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;curriculum:RecordRow;course:RecordRow;units:PrescribedUnit[]};
const officialSyllabusStatus=(r:RecordRow)=>['Published','Adopted'].includes(r.status);
const usableAcademicRecord=(r:RecordRow)=>!['Deleted','Archived','Inactive','Withdrawn','Revoked'].includes(r.status);
const syllabusText=(value:unknown)=>typeof value==='string'?value.trim():'';
const syllabusTitleKey=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();
const isDigitalCourseRecord=(r:RecordRow)=>!!(r.draftPayload||r.structure||r.courseFamily||r.template||r.format);
function prescribedUnits(data:Data,syllabus:RecordRow):PrescribedUnit[]{
 let raw:unknown=[];
 try{raw=JSON.parse(syllabus.units||'[]')}catch{}
 const unitRows=(data.syllabusUnits||[]).filter(r=>(r.syllabus||r.syllabusId||r.syllabusVersionId)===syllabus.id&&usableAcademicRecord(r));
 const entries=unitRows.length?unitRows:Array.isArray(raw)?raw:[];
 const seen=new Set<string>();
 return entries.flatMap((entry:unknown,index:number)=>{
  if(!entry||typeof entry!=='object')return [];
  const unit=entry as Record<string,unknown>;
  const name=syllabusText(unit.name)||syllabusText(unit.title);
  const unitId=syllabusText(unit.id)||syllabus.id+':unit:'+index;
  if(!name||seen.has(unitId))return [];
  seen.add(unitId);
  const separate=(data.syllabusTopics||[]).filter(t=>(t.unit||t.unitId)===unitId&&(!(t.syllabus||t.syllabusId||t.syllabusVersionId)||(t.syllabus||t.syllabusId||t.syllabusVersionId)===syllabus.id)&&usableAcademicRecord(t));
  const items:unknown[]=separate.length?separate:Array.isArray(unit.topics)?unit.topics:syllabusText(unit.topics).split(/\r?\n/);
  const topicIds=new Set<string>();
  const topics=items.flatMap((item,i)=>{
   const obj=item&&typeof item==='object'?item as Record<string,unknown>:undefined;
   const title=typeof item==='string'?item.trim():syllabusText(obj?.name)||syllabusText(obj?.title)||syllabusText(obj?.topic);
   const topicId=syllabusText(obj?.id)||unitId+':topic:'+i;
   if(!title||topicIds.has(topicId))return [];
   topicIds.add(topicId);return [{id:topicId,name:title}];
  });
  return [{id:unitId,name,hours:syllabusText(unit.hours)||syllabusText(unit.teachingHours),outcomes:syllabusText(unit.outcomes)||syllabusText(unit.objectives),resources:syllabusText(unit.resources),topics}];
 });
}
function availableCourseSyllabi(data:Data):CourseSyllabus[]{
 const versions=[...(data.syllabi||[]),...(data.syllabusVersions||[])];
 const seen=new Set<string>();
 return versions.flatMap(syllabus=>{
  if(seen.has(syllabus.id)||!officialSyllabusStatus(syllabus)||!syllabus.version)return [];
  const mapping=(data.curriculumCourses||[]).find(r=>r.id===(syllabus.mapping||syllabus.curriculumCourse||syllabus.mappingId)&&usableAcademicRecord(r));
  if(!mapping)return [];
  const curriculum=(data.curricula||[]).find(r=>r.id===mapping.curriculum&&['Approved','Published','Adopted','Active'].includes(r.status));
  const programme=(data.programmes||[]).find(r=>r.id===curriculum?.programme&&usableAcademicRecord(r));
  const course=(data.courses||[]).find(r=>r.id===mapping.course&&usableAcademicRecord(r)&&!isDigitalCourseRecord(r));
  if(!curriculum||!programme||!course||!course.code)return [];
  const units=prescribedUnits(data,syllabus);
  if(!units.length||units.some(u=>!u.topics.length))return [];
  seen.add(syllabus.id);return [{syllabus,mapping,programme,curriculum,course,units}];
 });
}
function readPinnedSyllabus(fields:Draft['fields']):CourseSyllabus|undefined{
 if(!fields.syllabusId||!fields.syllabusSnapshot)return;
 try{
  const p=JSON.parse(fields.syllabusSnapshot) as CourseSyllabus;
  if(p?.syllabus?.id===fields.syllabusId&&p.syllabus.version===fields.syllabusVersion&&p.course?.id===fields.syllabusCourseId&&p.curriculum?.id===fields.syllabusCurriculumId&&p.programme?.id===fields.syllabusProgrammeId&&p.mapping?.id===fields.syllabusMappingId&&Array.isArray(p.units)&&p.units.length&&p.units.every(u=>typeof u.id==='string'&&Array.isArray(u.topics)&&u.topics.length))return p;
 }catch{}
}
const syllabusPinKeys=['syllabusId','syllabusVersion','syllabusReference','syllabusProgrammeId','syllabusCurriculumId','syllabusCourseId','syllabusMappingId','syllabusSnapshot','syllabusStructureGenerated','syllabusCoverage','syllabusCoverageDetail','syllabusEffective','syllabusAuthority','syllabusOwner','syllabusSourceType','syllabusCurriculumVersion'];
function clearSyllabusPin(fields:Draft['fields']):Draft['fields']{
 const next={...fields};
 for(const k of Object.keys(next))if(syllabusPinKeys.includes(k)||k.startsWith('syllabusSource:'))delete next[k];
 return next;
}
function writeSyllabusReference(fields:Draft['fields'],node:string,source:CourseSyllabus,kind:'unit'|'topic',recordId:string){
 const prefix='syllabusSource:'+node+':';
 fields[prefix+'recordType']=kind;
 fields[prefix+'recordId']=recordId;
 fields[prefix+'version']=source.syllabus.version;
 fields[prefix+'syllabusId']=source.syllabus.id;
}
function syllabusReference(fields:Draft['fields'],node:string,source:CourseSyllabus,kind:'unit'|'topic'='topic'){
 const p='syllabusSource:'+node+':';
 return fields[p+'syllabusId']===source.syllabus.id&&fields[p+'version']===source.syllabus.version&&fields[p+'recordType']===kind?fields[p+'recordId']||'':'';
}
function pinCourseSyllabus(d:Draft,source:CourseSyllabus):Draft{
 const {syllabus,mapping,programme,curriculum,course,units}=source;
 const fields:Draft['fields']={...clearSyllabusPin(d.fields),syllabusId:syllabus.id,syllabusVersion:syllabus.version,syllabusReference:syllabus.reference||'',syllabusProgrammeId:programme.id,syllabusCurriculumId:curriculum.id,syllabusCourseId:course.id,syllabusMappingId:mapping.id,syllabusSnapshot:JSON.stringify(source),syllabusEffective:syllabus.effective||'',syllabusAuthority:syllabus.owner||syllabus.authority||'',syllabusOwner:syllabus.owner||'',syllabusSourceType:syllabus.sourceType||syllabus.source||'',syllabusCurriculumVersion:curriculum.version||'',assessmentProgramme:programme.id,assessmentCurriculum:curriculum.id,assessmentAcademicCourse:course.id,academicSyllabusVersion:syllabus.version,academicApprovalReference:syllabus.reference||'',academicRegulation:[curriculum.name,curriculum.version?'v'+curriculum.version:''].filter(Boolean).join(' · '),academicSemester:mapping.semester||d.fields.academicSemester||'',academicCourseCategory:mapping.category||d.fields.academicCourseCategory||'',code:d.fields.code?.trim()||course.code,name:d.fields.name?.trim()||course.name||'',academicLevel:programme.level||d.fields.academicLevel||''};
 if(course.credits&&Number(course.credits)>0){fields.nature='Credit Bearing';fields.credits=course.credits;fields.creditFramework=programme.credit||fields.creditFramework||'';}
 for(const [key,value] of [['lecture',syllabus.lecture||course.lecture],['tutorial',syllabus.tutorial||course.tutorial],['practical',syllabus.practical||course.practical]] as const)if(value)fields[key]=value;
 if(!fields.syllabusObjectives)fields.syllabusObjectives=units.map(u=>u.outcomes).filter(Boolean).join('\n');
 if(!fields.syllabusReferences)fields.syllabusReferences=[...new Set(units.map(u=>u.resources).filter(Boolean))].join('\n');
 // Safe initial mapping for existing content: use an exact, unambiguous prescribed title.
 // Content and hierarchy remain untouched; the author can explicitly correct mappings.
 const all=units.flatMap(u=>u.topics);
 for(const chapter of d.chapters){
  const matchingUnits=units.filter(u=>syllabusTitleKey(u.name)===syllabusTitleKey(chapter.title));
  const unit=matchingUnits.length===1?matchingUnits[0]:undefined;
  if(unit)writeSyllabusReference(fields,chapter.id,source,'unit',unit.id);
  for(const lesson of chapter.lessons){
   const candidates=(unit?.topics||all).filter(t=>syllabusTitleKey(t.name)===syllabusTitleKey(lesson.title));
   const lessonTopic=candidates.length===1?candidates[0]:undefined;
   if(lessonTopic)writeSyllabusReference(fields,lesson.id,source,'topic',lessonTopic.id);
   for(const t of lesson.topics){
    const exact=(unit?.topics||all).filter(p=>syllabusTitleKey(p.name)===syllabusTitleKey(t.title));
    if(exact.length===1)writeSyllabusReference(fields,t.id,source,'topic',exact[0].id);
    else if(lessonTopic&&lesson.topics.length===1)writeSyllabusReference(fields,t.id,source,'topic',lessonTopic.id);
   }
  }
 }
 return {...d,fields};
}
function generateFromPinnedSyllabus(d:Draft,source:CourseSyllabus,names:string[],format:string):Draft{
 if(d.chapters.some(c=>c.lessons.some(l=>l.topics.length)))throw Error('Existing learning items are protected. Map them instead of replacing them.');
 const fields=hierarchyFields(d.fields,names,format);
 const oldIds=new Set(flattenTree(structureTree(d,names.length)).map(e=>e.node.id));
 for(const k of Object.keys(fields))if(oldIds.has(k.split(':')[1]))delete fields[k];
 delete fields.structureModules;
 const makeTopic=(t:PrescribedTopic):Topic=>{
  const node=id();writeSyllabusReference(fields,node,source,'topic',t.id);
  return {id:node,title:t.name,type:'',description:'',duration:'',source:'',file:'',completion:'Manual acknowledgement',required:'Required',config:''};
 };
 const depth=names.length;
 let chapters:Draft['chapters']=source.units.map(unit=>{
  const node=id();writeSyllabusReference(fields,node,source,'unit',unit.id);
  fields['syllabusUnitHours:'+node]=unit.hours;
  fields['syllabusUnitObjectives:'+node]=unit.outcomes;
  return {id:node,title:unit.name,lessons:depth>=3?unit.topics.map(t=>{const node=id();writeSyllabusReference(fields,node,source,'topic',t.id);return {id:node,title:t.name,topics:[makeTopic(t)]}}):[{id:id(),title:'Content',topics:unit.topics.map(makeTopic)}]};
 });
 if(depth===4)fields.structureModules=JSON.stringify(source.units.map((u,i)=>{const node=id();writeSyllabusReference(fields,node,source,'unit',u.id);return {id:node,title:u.name,chapterIds:[chapters[i].id]}}));
 if(depth===1){
  const hiddenUnitIds=new Set(chapters.map(c=>c.id));
  for(const key of Object.keys(fields))if(hiddenUnitIds.has(key.split(':')[1]))delete fields[key];
  chapters=[{id:id(),title:'Content 1',lessons:[{id:id(),title:'Content',topics:chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics))}]}];
 }
 fields.syllabusStructureGenerated='Yes';
 return {...d,fields,chapters};
}
function getCourseSyllabusCoverage(d:Draft,source:CourseSyllabus,ready:(t:Topic)=>boolean){
 const topics=d.chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics));
 const prescribed=new Set(source.units.flatMap(u=>u.topics.map(t=>t.id)));
 const mapped=new Set<string>(),covered=new Set<string>();
 let supplementary=0;
 for(const t of topics){
  const ref=syllabusReference(d.fields,t.id,source);
  if(!prescribed.has(ref)){supplementary++;continue;}
  mapped.add(ref);if(ready(t))covered.add(ref);
 }
 const units=source.units.map(u=>{
  const count=u.topics.filter(t=>covered.has(t.id)).length;
  const mappedCount=u.topics.filter(t=>mapped.has(t.id)).length;
  const total=u.topics.length;
  return {id:u.id,name:u.name,total,mapped:mappedCount,covered:count,status:count===total?'Mapped':count?'Partial':'Missing',missing:u.topics.filter(t=>!covered.has(t.id)).map(t=>t.name)};
 });
 const percent=units.length?Math.round(units.reduce((sum,u)=>sum+u.covered/u.total,0)/units.length*100):0;
 return {percent,units,supplementary};
}
function courseCodeExists(records:RecordRow[],draft:Draft):boolean{
 const code=syllabusTitleKey(draft.fields.code||'');if(!code)return false;
 const pinned=readPinnedSyllabus(draft.fields);
 return records.some(r=>r.id!==draft.id&&!(draft.fields.courseFamily&&(r.courseFamily===draft.fields.courseFamily||r.id===draft.fields.courseFamily))&&syllabusTitleKey(r.code||'')===code&&!(pinned&&r.id===pinned.course.id&&!isDigitalCourseRecord(r)));
}

export default function CreateCourse(){const router=useRouter();const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[draft,F]=useState<Draft|null>(null),[collapsed,C]=useState(false),[error,E]=useState(''),[notice,N]=useState(''),[tagInput,ST]=useState(''),[editingEditor,EE]=useState<string>(''),[imageBusy,IB]=useState(false);const [assessmentTab,AT]=useState(0);const imageLock=useRef(false);const saveLock=useRef(false);const [preview,PV]=useState<Topic|null>(null);const [videoReviewMode,VRM]=useState<'author'|'preview'>('preview');const files=useRef<Record<string,File>>({});const [,refreshFiles]=useState(0);const [restoring,SR]=useState(true),[uploading,SU]=useState(false);const [topicCategories,SC]=useState<Record<string,string>>({});const [structureSelection,SS]=useState(ROOT);const [structureFeedback,SF]=useState('');const structureHistory=useRef<{past:{before:Draft;after:Draft}[];future:{before:Draft;after:Draft}[]}>({past:[],future:[]});
 const metadataScope=session?.institutionId&&draft?'neurolxp-course-metadata-layout:v1:'+encodeURIComponent(session.institutionId)+':'+encodeURIComponent(draft.fields.template||'Blank Course'):'';
 const [metadataSaved,setMetadataSaved]=useState<{scope:string;orders:MetadataOrders}>({scope:'',orders:{}});
 const [metadataPending,setMetadataPending]=useState<MetadataOrders|null>(null);
 const metadataDrag=useRef<{group:string;key:string}|null>(null);
 const [metadataDrop,setMetadataDrop]=useState<{group:string;key:string}|null>(null);
 const [metadataMoveMenu,setMetadataMoveMenu]=useState<{group:string;key:string}|null>(null);
 useEffect(()=>{
  setMetadataSaved({scope:metadataScope,orders:metadataScope?readMetadataOrders(metadataScope):{}});
  setMetadataPending(null);metadataDrag.current=null;setMetadataDrop(null);setMetadataMoveMenu(null);
 },[metadataScope]);
 useEffect(()=>{if(draft?.step!==1){setMetadataPending(null);metadataDrag.current=null;setMetadataDrop(null);setMetadataMoveMenu(null);}},[draft?.step]);
 useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}const institutionId=v.institutionId;S(v);D(load(institutionId));void (async()=>{try{{const params=new URLSearchParams(window.location.search);const resume=params.get('draft');const saved=resume?(load(institutionId).courses||[]).find(r=>r.id===resume&&['Draft','Revision Required'].includes(r.status)):undefined;if(resume&&!saved?.draftPayload){router.replace('/course-management/all-courses');return}const old=await readCourseDraft(resume?saved!.draftPayload:params.has('new')?null:localStorage.getItem('neurolxp-create-course:'+institutionId));if(old){const fields={...old.fields};if(fields.template==='Academic Course')fields.template='Blank Course';for(const k of ['programme','curriculum','semester','creditCategory','electiveBasket','faculty','term','start','end','link'])delete fields[k];const restored:Draft={...old,fields,flowVersion:3,step:old.flowVersion===3?Math.max(0,Math.min(6,old.step)):(()=>{const previous=old.flowVersion===2?Math.min(8,old.step):Math.max(0,old.step-1);return previous>=8?6:Math.min(5,previous)})()};void hydrateLearningDocuments(restored.chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics.map(t=>t.document)))).then(()=>F(restored)).catch(()=>{E("Saved learning content could not be restored. Do not overwrite this draft.");SR(false)})}else F({...fresh(),flowVersion:3})}}catch(err){E(err instanceof Error?err.message:'Unable to restore course draft');SR(false)}})();C(window.innerWidth<=700)},[router]);
 useEffect(()=>{const institutionId=session?.institutionId;if(!institutionId)return;const refresh=()=>D(load(institutionId as string));window.addEventListener('focus',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('focus',refresh);window.removeEventListener('storage',refresh)}},[session?.institutionId]);
 useEffect(()=>{if(!draft)return;let active=true;const topics=draft.chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics));void Promise.all(topics.filter(t=>t.fileKey&&files.current[t.id]?.name!==t.file).map(async t=>{try{const blob=await readPdf(t.fileKey!);if(active&&blob.size)files.current[t.id]=new File([blob],t.file,{type:blob.type})}catch{}})).finally(()=>{if(active){SR(false);refreshFiles(v=>v+1)}});return()=>{active=false}},[draft]);
 if(!session?.institutionId||!draft)return <main>{error||'Opening Create Course…'}{error&&<Link href="/course-management/all-courses"> Back to All Courses</Link>}</main>;const tenant: string = session.institutionId;const key='neurolxp-create-course:'+tenant;const allow=(a:string)=>isAdmin(session)&&permitted(tenant,session.role,session.email,'Course Management',a);if(!allow('create'))return <main>Course creation permission is required.</main>;
 const f=draft.fields;
 const step2AcademicTemplate=f.template==='Academic & Curriculum';
 const pinnedSyllabus=step2AcademicTemplate?readPinnedSyllabus(f):undefined;
 const publishedSyllabi=step2AcademicTemplate?availableCourseSyllabi(data):[];
 const syllabusChoices=publishedSyllabi.filter(x=>(!f.assessmentProgramme||x.programme.id===f.assessmentProgramme)&&(!f.assessmentCurriculum||x.curriculum.id===f.assessmentCurriculum));
 const syllabusOptions=[{value:'',label:'Select published syllabus'},...syllabusChoices.map(x=>({value:x.syllabus.id,label:[x.course.code,x.course.name,'v'+x.syllabus.version,x.curriculum.name,x.syllabus.effective?'Effective '+x.syllabus.effective:''].filter(Boolean).join(' · ')}))];
 if(pinnedSyllabus&&!syllabusOptions.some(x=>x.value===pinnedSyllabus.syllabus.id))syllabusOptions.push({value:pinnedSyllabus.syllabus.id,label:pinnedSyllabus.course.code+' · v'+pinnedSyllabus.syllabus.version+' (pinned)'});

 const step2FlexibleTemplate=f.template==='Blank Course'||f.template==='Custom Template';
 const step2AcademicMetadata=step2AcademicTemplate||(step2FlexibleTemplate&&f.nature==='Credit Bearing');
 const step2LearningReferences=step2AcademicMetadata||f.template==='Blank Course';
 const step2CreditBearing=step2AcademicMetadata&&f.nature==='Credit Bearing';
 const useGenericEvaluation=f.templateRevision==='3'?step2AcademicMetadata:step2AcademicMetadata||f.template==='Blank Course'||f.template==='Practical & Laboratory'||!extendedTemplates[f.template];
 const step2AcademicKeys=['academicLevel','lecture','tutorial','practical','acrossSemesters'];
 const isLab=f.template==='Practical & Laboratory';const revised=f.templateRevision==='3';const extended=(revised?revisedTemplates[f.template]:undefined)||extendedTemplates[f.template];const showBloom=!!extended||isLab||f.template==='Blank Course';const flowSteps=isLab?['Template','Laboratory Details','Image & Card','Experiments & Practical Tasks','Practical Evaluation & Outcomes','Laboratory Settings & Ownership','Review & Publish']:extended?.steps||steps;const activeRecord=(r:RecordRow)=>!['Deleted','Archived','Inactive'].includes(r.status);const linkedCurricula=(data.curricula||[]).filter(r=>activeRecord(r)&&(data.curriculumCourses||[]).some(m=>activeRecord(m)&&m.course===(pinnedSyllabus?.course.id||draft.id)&&m.curriculum===r.id));const programmes=(data.programmes||[]).filter(r=>activeRecord(r)&&(!linkedCurricula.length||linkedCurricula.some(c=>c.programme===r.id)));const academicApplicable=step2AcademicMetadata;const visibleAssessmentTab=!academicApplicable&&(assessmentTab===1||assessmentTab===3)?0:assessmentTab;const programme=academicApplicable?((pinnedSyllabus?.programme||programmes.find(r=>r.id===f.assessmentProgramme)||(programmes.length===1?programmes[0]:undefined))):undefined;let policies:RecordRow[]=[];try{policies=JSON.parse(localStorage.getItem(setupKey(tenant))||'{}').policies||[]}catch{}const curricula=(data.curricula||[]).filter(r=>activeRecord(r)&&r.programme===programme?.id&&(!linkedCurricula.length||linkedCurricula.some(c=>c.id===r.id)));const curriculum=pinnedSyllabus?.curriculum||curricula.find(r=>r.id===f.assessmentCurriculum)||(curricula.length===1?curricula[0]:undefined);const policy=policies.find(r=>r.id===programme?.policy);const externalRule=f.assessmentPassingMode==='Overall and external';const splitScheme=f.assessmentScheme!=='Overall only';const programmeRecords=(key:string)=>(data[key]||[]).filter(r=>!!programme&&activeRecord(r)&&r.status==='Approved'&&r.programme===programme.id).sort((a,b)=>a.code.localeCompare(b.code,undefined,{numeric:true}));const peos=programmeRecords('peos');const pos=programmeRecords('pos');const psos=programmeRecords('psos');const targets=academicApplicable?[...pos,...psos]:[];const eligibleCourseIds=new Set((data.curriculumCourses||[]).filter(r=>activeRecord(r)&&curricula.some(c=>c.id===r.curriculum)&&(!curriculum||r.curriculum===curriculum.id)).map(r=>r.course));const academicCourses=(data.courses||[]).filter(r=>activeRecord(r)&&r.id!==draft.id&&eligibleCourseIds.has(r.id));const norm=(v:string|null|undefined)=>(v||'').trim().toLowerCase();const exactCourses=academicCourses.filter(r=>norm(f.code)&&norm(r.code)===norm(f.code));const nameCourses=academicCourses.filter(r=>norm(f.name)&&norm(r.name)===norm(f.name));const academicCourse=pinnedSyllabus?.course||(exactCourses.length===1?exactCourses[0]:exactCourses.length===0&&nameCourses.length===1?nameCourses[0]:undefined);const masterCO=(data.cos||[]).filter(r=>activeRecord(r)&&r.course===draft.id);const sourceCO=(data.cos||[]).filter(r=>!!academicCourse&&r.course===academicCourse.id&&activeRecord(r)&&['Approved','Saved','Active'].includes(r.status||'Saved'));const importedCO=sourceCO.filter(r=>!masterCO.some(m=>m.id===`${draft.id}:academic:${r.id}`||norm(m.code)===norm(r.code))).map(r=>({id:`${draft.id}:academic:${r.id}`,code:r.code,name:r.name,mapping:Object.fromEntries(targets.map(t=>[t.id,(data.mapping||[]).find(m=>activeRecord(m)&&['Approved','Saved','Active'].includes(m.status||'Saved')&&m.co===r.id&&m.outcome===t.id)?.strength||'0']))}));const inheritedCO=[...masterCO.map(r=>({id:r.id,code:r.code,name:r.name,mapping:{} as Record<string,string>})),...importedCO];const savedOutcomes=[...inheritedCO.map(r=>({...r,mapping:{...r.mapping,...draft.outcomes.find(o=>o.id===r.id)?.mapping}})),...draft.outcomes.filter(o=>!inheritedCO.some(r=>r.id===o.id)&&(!!pinnedSyllabus||!o.id.startsWith(`${draft.id}:academic:`))&&!inheritedCO.some(r=>norm(r.code)===norm(o.code)&&!o.name.trim()&&!Object.values(o.mapping).some(v=>v!=='0')))];const outcomes:Draft['outcomes']=savedOutcomes.length||!programme||!targets.length||f.assessmentInitialRows==='removed'?savedOutcomes:Array.from({length:6},(_,i)=>({id:`${draft.id}:initial-co:${i+1}`,code:`CO${i+1}`,name:'',mapping:{}}));const strength=(o:Draft['outcomes'][number],target:string)=>o.mapping[target]??(data.mapping||[]).find(r=>activeRecord(r)&&r.co===o.id&&r.outcome===target)?.strength??(data.mapping||[]).find(r=>activeRecord(r)&&r.co===sourceCO.find(c=>norm(c.code)===norm(o.code))?.id&&r.outcome===target)?.strength??'0';const bloomValue=(oid:string)=>f['bloom:'+oid]??masterCO.find(r=>r.id===oid)?.bloomLevel??sourceCO.find(r=>`${draft.id}:academic:${r.id}`===oid)?.bloomLevel??'';const bloomLabel=(oid:string)=>bloomOptions.find(x=>x.value===bloomValue(oid)&&x.value)?.label||'Not selected';const assessmentSnapshot=(step=draft.step):Draft=>!useGenericEvaluation?{...draft,step}:({...draft,step,fields:{...draft.fields,assessmentProgramme:programme?.id||'',assessmentCurriculum:curriculum?.id||'',assessmentAcademicCourse:academicCourse?.id||''},outcomes:outcomes.map(o=>({...o,mapping:{...o.mapping,...Object.fromEntries(targets.map(t=>[t.id,strength(o,t.id)]))}}))});const updateOutcome=(oid:string,patch:Partial<Draft['outcomes'][number]>)=>F({...draft,outcomes:outcomes.map(o=>o.id===oid?{...o,...patch}:o)});const components=['Quizzes','Assignment','Mid-term','Attendance'];const componentLabel=(k:string)=>isLab?({Quizzes:'Experiment Execution',Assignment:'Laboratory Record','Mid-term':'Internal Practical Test',Attendance:'Viva Voce'} as Record<string,string>)[k]||k:k;const componentTotal=components.reduce((n,k)=>n+Number(f['assessment'+k]||0),0);const hasComponents=components.some(k=>!!f['assessment'+k]);const weightsValid=[f.internal,f.external].every(v=>v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100)&&Math.abs(Number(f.internal)+Number(f.external)-100)<0.000001;const rows=(k:string)=>data[k]||[];
 // Feedback uses existing institution-scoped survey records; no sample surveys are created.
 const publishedFeedbackSurveys=(source:Data)=>(source.surveys||[]).filter(r=>r.status==='Published'&&!!r.id&&!!r.version);
 const feedbackSurveys=publishedFeedbackSurveys(data);
 const selectedFeedbackSurvey=feedbackSurveys.find(r=>r.id===f.feedbackSurveyId&&r.version===f.feedbackSurveyVersion);
 const feedbackSurveyOptions=[{value:'',label:'Select published survey'},...feedbackSurveys.map(r=>({value:JSON.stringify([r.id,r.version]),label:(r.name||r.title||r.id)+' · v'+r.version}))];
 const feedbackSurveyValue=f.feedbackSurveyId&&f.feedbackSurveyVersion?JSON.stringify([f.feedbackSurveyId,f.feedbackSurveyVersion]):'';
 if(feedbackSurveyValue&&!selectedFeedbackSurvey)feedbackSurveyOptions.push({value:feedbackSurveyValue,label:'Saved survey version (unavailable)'});
 const changeFeedbackSurvey=(value:string)=>{const survey=feedbackSurveys.find(r=>JSON.stringify([r.id,r.version])===value);F(d=>d?({...d,fields:{...d.fields,feedbackSurveyId:survey?.id||'',feedbackSurveyVersion:survey?.version||''}}):d);E('');};
 const toggleFeedback=(enabled:boolean)=>{F(d=>d?({...d,fields:{...d.fields,feedbackEnabled:enabled?'Yes':'No',...(!enabled?{feedbackSurveyId:'',feedbackSurveyVersion:''}:{})}}):d);E('');};
let categoryUnits:{kind:string;name:string;status?:string}[]=[];try{const setup=JSON.parse(localStorage.getItem(setupKey(tenant))||'{}');if(Array.isArray(setup.units))categoryUnits=setup.units}catch{}const categoryNames=Array.from(new Set([...rows('courseCategories').filter(r=>!['deleted','archived','inactive','hidden'].includes((r.status||'').toLowerCase())&&r.visibility!=='Hidden').map(r=>r.name),...categoryUnits.filter(u=>/department/i.test(u.kind)&&!['deleted','archived','inactive'].includes((u.status||'').toLowerCase())).map(u=>u.name),...rows('courses').filter(r=>r.status!=='Deleted').map(r=>r.category),f.category].filter((v):v is string=>typeof v==='string'&&v.trim()!=='').map(v=>v.trim()))).sort((a,b)=>a.localeCompare(b));const recordOptions=(a:RecordRow[])=>[{value:'',label:'Select'},...a.map(r=>({value:r.id,label:r.name||r.code||r.id}))];const set=(k:string,v:string)=>F(d=>d?({...d,fields:{...d.fields,...(k==='template'&&d.fields.template==='Practical & Laboratory'&&v!=='Practical & Laboratory'?{structureFormat:d.fields.labPreviousFormat||'Standard',structureLevel1:d.fields.labPreviousLevel1||'',structureLevel2:d.fields.labPreviousLevel2||'',structureLevel3:d.fields.labPreviousLevel3||''}:{}),[k]:v}}):d);const persist=async(d:Draft)=>{if(saveLock.current)return false;if(imageLock.current||uploading||restoring){E('Wait for content processing to finish.');return false}saveLock.current=true;try{const compact=await compactCourseDocuments(tenant,d);const pointer=await storeCourseDraft(tenant,compact);localStorage.setItem(key,pointer);return true}catch(err){E(err instanceof Error?err.message:'Changes could not be saved.');return false}finally{saveLock.current=false}};
 const chooseImage=async(k:'banner'|'thumbnail',file:File)=>{if(imageLock.current)return;E('');N('');if(!['image/jpeg','image/png'].includes(file.type)||file.size>10*1024*1024){E('Choose a JPG or PNG image up to 10 MB.');return}imageLock.current=true;IB(true);let url='';try{url=URL.createObjectURL(file);const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');canvas.width=k==='banner'?1600:800;canvas.height=k==='banner'?600:450;const ctx=canvas.getContext('2d');if(!ctx)throw Error();const scale=Math.max(canvas.width/img.width,canvas.height/img.height);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,(canvas.width-img.width*scale)/2,(canvas.height-img.height*scale)/2,img.width*scale,img.height*scale);let result=canvas.toDataURL('image/jpeg',.82);if(result.length>700000)result=canvas.toDataURL('image/jpeg',.55);if(result.length>1000000)throw Error();F(d=>d?({...d,fields:{...d.fields,[k]:result,[k+'Name']:file.name}}):d)}catch{E('Unable to process this image. Choose a smaller valid JPG or PNG.')}finally{if(url)URL.revokeObjectURL(url);imageLock.current=false;IB(false)}};
 const imageField=(k:'banner'|'thumbnail',label:string,hint:string)=><div className={s.imageField}><label>{label}<div className={s.filePicker}><input type="file" accept="image/jpeg,image/png" disabled={imageBusy} aria-label={label} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void chooseImage(k,file)}}/><span title={f[k+'Name']||''}>{f[k+'Name']||(f[k]?'Saved image':'No file chosen')}</span>{f[k]&&<button type="button" disabled={imageBusy} aria-label={`Remove ${label}`} onClick={()=>F(d=>d?({...d,fields:{...d.fields,[k]:'',[k+'Name']:''}}):d)}>×</button>}</div></label><small>{hint}</small></div>;
 const field=(k:string,label:string,type='text',options?:{value:string;label:string}[]) => <label key={k} className={k==='name'?s.courseNameField:undefined}>{label}{k==='academicSyllabusVersion'&&step2AcademicTemplate&&(publishedSyllabi.length>0||!!f.syllabusId||!!academicCourse&&!isDigitalCourseRecord(academicCourse))?<Drop value={f.syllabusId||''} options={syllabusOptions} onChange={selectSyllabus}/>:k==='name'?<textarea className={s.courseNameInput} rows={1} value={f[k]||''} onChange={e=>set(k,e.target.value.replace(/[\r\n]+/g,' '))}/>:options?<Drop value={f[k]||''} options={options} onChange={v=>set(k,v)}/>:type==='textarea'?<textarea value={f[k]||''} onChange={e=>set(k,e.target.value)}/>:<input type={type} min={type==='number'?0:undefined} value={f[k]||''} onChange={e=>set(k,e.target.value)}/>}</label>;
 const editingMetadata=metadataPending!==null;
 const savedMetadataOrders=metadataSaved.scope===metadataScope?metadataSaved.orders:{};
 const metadataOrders=metadataPending??savedMetadataOrders;
 const stopMetadataDrag=()=>{metadataDrag.current=null;setMetadataDrop(null)};
 const metadataMove=(group:string,keys:string[],from:string,to:number)=>{
  if(!keys.includes(from))return;
  const index=keys.indexOf(from),at=Math.max(0,Math.min(keys.length-1,to));
  if(index===at)return;
  const next=[...keys];next.splice(index,1);next.splice(at,0,from);
  // Start a working layout on the first drag, without a separate customization mode.
  setMetadataPending(old=>{const current=old??savedMetadataOrders;return {...current,[group]:mergeMetadataKeys(current[group]||keys,next)};});
  setMetadataMoveMenu(null);N('');
 };
 const orderedMetadata=(group:string,content:ReactNode)=>{
  const nodes=metadataElements(content),byKey=new Map(nodes.map(node=>[String(node.key),node]));
  return metadataKeys([...byKey.keys()],metadataOrders[group]).map(key=>byKey.get(key)!);
 };
 const metadataItem=(group:string,node:MetadataElement,keys:string[])=>{
  const fieldKey=String(node.key),index=keys.indexOf(fieldKey),fieldName=metadataFieldName(node);
  const wide=[s.extendedWide,s.syllabusWide,s.metadataWide].some(c=>node.props.className?.split(' ').includes(c));
  const menuOpen=metadataMoveMenu?.group===group&&metadataMoveMenu.key===fieldKey;
  const move=(position:number)=>metadataMove(group,keys,fieldKey,position);
  return <div key={fieldKey} className={s.metadataItem} data-wide={wide} data-drop={metadataDrop?.group===group&&metadataDrop.key===fieldKey?'true':undefined}
   onDragOver={e=>{const from=metadataDrag.current;if(!from||from.group!==group||from.key===fieldKey||!keys.includes(from.key))return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='move';setMetadataDrop(old=>old?.group===group&&old.key===fieldKey?old:{group,key:fieldKey});}}
   onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setMetadataDrop(old=>old?.group===group&&old.key===fieldKey?null:old);}}
   onDrop={e=>{const from=metadataDrag.current;if(!from||from.group!==group||!keys.includes(from.key))return;e.preventDefault();e.stopPropagation();stopMetadataDrag();metadataMove(group,keys,from.key,index);}}>
   <div className={s.metadataControls} aria-label={'Field order: '+fieldName}>
    <button type="button" className={s.metadataGrip} draggable={keys.length>1} disabled={keys.length<2}
     aria-expanded={menuOpen} aria-label={'Reorder '+fieldName} title="Drag to reorder, or click for move options"
     onClick={()=>setMetadataMoveMenu(old=>old?.group===group&&old.key===fieldKey?null:{group,key:fieldKey})}
     onKeyDown={e=>{if(e.key==='Escape'){setMetadataMoveMenu(null);return;}const position=e.key==='Home'?0:e.key==='End'?keys.length-1:e.key==='ArrowUp'||e.key==='ArrowLeft'?index-1:e.key==='ArrowDown'||e.key==='ArrowRight'?index+1:null;if(position!==null){e.preventDefault();move(position);}}}
     onDragStart={e=>{if(keys.length<2){e.preventDefault();return;}metadataDrag.current={group,key:fieldKey};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-neurolxp-metadata-field',fieldKey);setMetadataMoveMenu(null);}} onDragEnd={stopMetadataDrag}><MetadataGrip/></button>
    {menuOpen&&<div className={s.metadataMoveMenu} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setMetadataMoveMenu(null);}}}>
     <button type="button" disabled={index===0} onClick={()=>move(0)}>Move to first</button>
     <button type="button" disabled={index===0} onClick={()=>move(index-1)}>Move earlier</button>
     <button type="button" disabled={index===keys.length-1} onClick={()=>move(index+1)}>Move later</button>
     <button type="button" disabled={index===keys.length-1} onClick={()=>move(keys.length-1)}>Move to last</button>
    </div>}
   </div>{metadataLabelNode(node)}
  </div>;
 };
 const metadataGrid=(group:string,className:string,content:ReactNode,omit?:string)=>{
  const nodes=orderedMetadata(group,content),keys=nodes.map(node=>String(node.key));
  return <div className={className}>{nodes.filter(node=>String(node.key)!==omit).map(node=>metadataItem(group,node,keys))}</div>;
 };
 const saveMetadataLayout=()=>{
  if(!metadataScope||!metadataPending)return;
  try{localStorage.setItem(metadataScope,JSON.stringify(metadataPending));setMetadataSaved({scope:metadataScope,orders:metadataPending});setMetadataPending(null);stopMetadataDrag();setMetadataMoveMenu(null);N('Metadata layout saved.');E('');}
  catch{E('Unable to save the metadata layout in this browser.');}
 };
 const metadataToolbar=<div className={s.metadataLayoutToolbar}>
  <p>Drag fields using the six-dot handle. Click the handle for move options.</p>
  <div><button type="button" onClick={()=>{setMetadataPending({});stopMetadataDrag();setMetadataMoveMenu(null);N('');}}>Reset layout</button>{editingMetadata&&<button type="button" onClick={()=>{setMetadataPending(null);stopMetadataDrag();setMetadataMoveMenu(null);}}>Cancel</button>}<button type="button" disabled={!metadataScope||!editingMetadata} onClick={saveMetadataLayout} className={s.primary}>Save Layout</button></div>
 </div>;
 const labFields:Record<number,[string,string,string?,string[]?][]>= {1:[['labMode','Laboratory mode *','text',['','Physical','Virtual','Coding / E-Lab','Hybrid']],['labObjectives','Laboratory objectives *','textarea'],['labResources','Equipment / software / resources *','textarea'],['labSafety','Safety and usage instructions *','textarea'],['labExpectedHours','Estimated laboratory hours','number']],4:[['labEvaluation','Practical evaluation method *','text',['','Demonstration','Practical examination','Observation and viva','Rubric-based evaluation']],['labEvidence','Evidence requirement *','text',['','Lab record','Code submission','Observation report','Demonstration','Multiple evidence types']],['labRubric','Evaluation criteria *','textarea'],['labViva','Viva required','text',['','Yes','No']],['labAttempts','Maximum practical attempts','number']],5:[['labSupervision','Supervision *','text',['','Faculty supervised','Independent practice','Mixed']],['labAccess','Laboratory access *','text',['','Scheduled access','Open practice','Approval required']],['labCompletion','Practical completion requirement *','text',['','All required tasks','All tasks and practical pass','Faculty verification']],['labSupervisor','Laboratory supervisor requirements','textarea']]};
 const labPanel=(step:number,title:string)=><section className={s.ownershipSection}><h2>{title}</h2><div className={s.syllabusGrid}>{(labFields[step]||[]).map(([k,label,type,options])=><div key={k} className={s.syllabusWide}>{type==='textarea'?<label>{label}<LabAutoTextarea value={f[k]||''} onChange={v=>set(k,v)}/></label>:field(k,label,type,options?opts(options):undefined)}</div>)}</div></section>;
 const extraFields=(items:TemplateField[])=>{const content=items.map(([k,label,kind])=><div key={k} className={kind==='textarea'?s.extendedWide:undefined}>{kind==='textarea'?<label>{label}<LabAutoTextarea value={f[k]||''} onChange={v=>set(k,v)}/></label>:field(k,label,kind==='percent'||kind==='positive'?'number':['date','time','url'].includes(kind)?kind:'text',kind.includes('|')?opts(['',...kind.split('|')]):undefined)}</div>);return draft.step===1?metadataGrid('template',s.extendedGrid,content):<div className={s.extendedGrid}>{content}</div>;};
 const templateFieldsFor=(step:number):TemplateField[]=>{
  const items=[...(extended?.fields[step]||[]),...(revised&&step2AcademicTemplate?(extendedTemplates[f.template]?.fields[step]||[]):[])];
  if(revised)return items.filter(([key])=>{const rules:Record<string,[string,string]>={"v3_2_5_1": ["v3_2_5_0", "Yes"], "v3_3_5_2": ["v3_3_5_1", "Yes"], "v3_8_5_4": ["v3_8_5_3", "Yes"], "v3_9_5_1": ["v3_9_5_0", "Yes"], "v3_12_5_1": ["v3_12_5_0", "Yes"], "v3_7_1_10": ["v3_7_1_9", "Yes"], "v3_7_1_11": ["v3_7_1_10", "Custom"], "v3_7_5_1": ["v3_7_5_0", "Yes"], "v3_8_1_9": ["v3_8_1_8", "Fixed duration"], "v3_11_5_1": ["v3_11_5_0", "Yes"]};const rule=rules[key];return !rule||f[rule[0]]===rule[1];});
  if(step!==1)return items;
  return items.filter(([key])=>{
   if(f.template==='Project & Research'&&(key==='projectMin'||key==='projectMax'))return !!f.projectMode&&f.projectMode!=='Individual';
   if(f.template==='Skill & Certification'&&key==='skillReference')return f.skillCertificate==='External certification preparation';
   return true;
  });
 };
 const revisedObjectiveEnabled=revised&&!academicApplicable&&!(f.template==='Custom Template'&&f.v3_12_4_0==='No');
 const revisedObjectivePanel=()=>revisedObjectiveEnabled&&<section className={s.ownershipSection}><h2>Learning objectives & content mapping</h2><p>Map each objective to the relevant learning items. External evaluation remains configuration only.</p>{draft.outcomes.map(o=><div className={s.lesson} key={o.id}><div className={s.grid}><label>Objective code *<input value={o.code} onChange={e=>updateOutcome(o.id,{code:e.target.value})}/></label><label>Objective description *<textarea value={o.name} onChange={e=>updateOutcome(o.id,{name:e.target.value})}/></label></div><div className={s.extendedGrid}>{allTopics.map(t=><button type="button" key={t.id} aria-pressed={o.mapping[t.id]==='1'} onClick={()=>{const mapping={...o.mapping};if(mapping[t.id]==='1')delete mapping[t.id];else mapping[t.id]='1';updateOutcome(o.id,{mapping});}}>{o.mapping[t.id]==='1'?'✓ ':''}{t.title||'Untitled learning item'}</button>)}</div><button type="button" onClick={()=>F({...draft,outcomes:draft.outcomes.filter(x=>x.id!==o.id)})}>Remove objective</button></div>)}<button type="button" onClick={()=>{let n=1;while(draft.outcomes.some(o=>o.code==='LO'+n))n++;F({...draft,outcomes:[...draft.outcomes,{id:id(),code:'LO'+n,name:'',mapping:{}}]});}}>＋ Add learning objective</button></section>;
 const extraPanel=(step:number)=>extended&&!!templateFieldsFor(step).length&&<section className={`${s.ownershipSection} ${s.extendedPanel}`}><h2>{extended.steps[step]}</h2>{extraFields(templateFieldsFor(step))}{f.template==='Live Masterclass'&&<p className={s.extendedNotice}>Session details are saved as course configuration. Actual scheduling, attendance and recordings remain in Course Offerings.</p>}{f.template==='Skill & Certification'&&step===4&&<p className={s.extendedNotice}>Credential and competency references are configuration only; issuance and verification integration are pending.</p>}</section>;
 const nodeFields=(level:number,node:string):TemplateField[]=>{if(level===0&&depth===1||level===1&&depth<3)return [];const make=(items:string[][])=>items.map(([k,l,t]):TemplateField=>[`${f.template}:${node}:${k}`,l,t]);if(revised&&revisedNodeFields[f.template])return make(revisedNodeFields[f.template][level]||[]);switch(f.template){case 'Live Masterclass':return (depth>=3?level===1:level===2)?make([['agenda','Session agenda *','textarea'],['type','Session type *','Course live class|Workshop|Guest lecture|Webinar|Team meeting'],['duration','Expected duration (minutes) *','positive'],['provider','Meeting platform *','NeuroLXP Meeting & Collaboration|Zoom|Microsoft Teams|Google Meet|Webex|Other'],['date','Session date','date'],['start','Start time','time'],['end','End time','time'],['timezone','Time zone','text'],['speaker','Speaker / host','text'],['link','Meeting link','url'],['materials','Materials / recording reference','text']]):[];case 'Project & Research':return level===0?make([['scope','Phase scope','textarea'],['method','Methodology','textarea']]):level===1?make([['outcome','Expected milestone outcome *','textarea'],['week','Relative completion week','positive'],['review','Review required','Yes|No'],['deadline','Milestone deadline','date'],['dependency','Milestone dependency / prerequisite','text']]):make([['type','Deliverable type *','Report|Proposal|Source code|Prototype|Presentation|Research paper|Portfolio'],['submission','Submission format *','File|Text|URL|Repository link|Video|Multiple files'],['instructions','Submission instructions *','textarea'],['revision','Revision allowed','Yes|No']]);case 'Skill & Certification':return level===0?make([['proficiency','Target proficiency *','Awareness|Beginner|Intermediate|Advanced|Expert'],['objectives','Skill objectives *','textarea']]):level===2?make([['result','Expected practice result *','textarea']]):[];case 'Blended Learning':return level===2?make([['type','Activity type *','Classroom|Self-paced|Live session|Practical|Assessment|Discussion|Project'],['instructions','Activity instructions *','textarea'],['provider','Meeting platform (live activity only)','NeuroLXP Meeting & Collaboration|Zoom|Microsoft Teams|Google Meet|Other']]):[];case 'Video Course':return level<2?make([['objectives','Learning objectives','textarea'],['hours','Estimated hours','positive']]):[];
case 'Custom Template':return make([['objective','Learning objective','textarea'],['instructions','Instructions / requirements','textarea']]);
case 'Academic & Curriculum':return level===2?make([['objective','Learning objective','textarea'],['co','Course outcome reference','text']]):[];
case 'Bootcamp & Intensive':return level===2?make([['taskType','Task type','Coding challenge|Practice|Project|Assessment|Workshop|Other'],['skill','Target skill','text'],['expected','Expected output','textarea']]):make([['schedule','Training schedule','text'],['tools','Tools / resources','text']]);
case 'Onboarding & Orientation':return level===2?make([['activity','Activity type','Checklist|Policy reading|Introduction|Meeting|Document|Assessment|Other'],['verification','Verification instructions','textarea']]):[];
case 'Compliance & Mandatory':return level===2?make([['policy','Policy reference / guideline','text'],['scenario','Scenario and acknowledgement instructions','textarea']]):[];
case 'Awareness & Outreach':return level===2?make([['activity','Activity type','Campaign|Workshop|Community activity|Survey|Discussion|Other'],['impact','Expected impact / evidence','textarea']]):[];
case 'Microlearning':return level===2?make([['takeaway','Key takeaway','textarea'],['reinforcement','Quick practice / reinforcement','textarea']]):[];
case 'Internship & Apprenticeship':return level===2?make([['evidence','Evidence type','Daily log|Journal|Portfolio|Work sample|Report|Demonstration'],['expected','Expected evidence / output','textarea'],['due','Due date','date']]):make([['task','Workplace task / milestone','textarea'],['supervisor','Supervisor instructions','textarea']]);
default:return []}};
 const checkExtra=(items:TemplateField[])=>{for(const [k,label,kind] of items){const v=f[k]?.trim();if(label.endsWith('*')&&!v&&(f.templateFlowVersion==='2'||!['bootDomain','onboardType','complianceCategory','outreachAudience','microObjective','internType'].includes(k)))return `Enter ${label.replace(/ \*$/,'')}.`;if(v&&(kind==='percent'||kind==='positive')&&(!Number.isFinite(Number(v))||Number(v)<(kind==='positive'?Number.MIN_VALUE:0)||(kind==='percent'&&Number(v)>100)))return `Enter a valid value for ${label}.`;}return '';};
 const allTopics=draft.chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics));const lessons=draft.chapters.flatMap(c=>c.lessons);const format=hierarchyFormat(f);const names=hierarchyNames(f);const depth=names.length;const detailed=depth===4;const first=names[detailed?1:0],second=names[detailed?2:1]||'Content',last=names[depth-1];const hasLessons=depth>=3;const modules=detailed?groupsFor(draft):[];const setModules=(m:typeof modules)=>set('structureModules',JSON.stringify(m));
 const showModuleOutcome=(level:string,nodeId:string)=>/^modules?$/i.test(level.trim())||!!f[moduleOutcomeKey(nodeId)];
 const moduleOutcomeEditor=(level:string,nodeId:string)=>showModuleOutcome(level,nodeId)?<label>Module Outcomes<textarea rows={3} value={f[moduleOutcomeKey(nodeId)]||''} onChange={e=>set(moduleOutcomeKey(nodeId),e.target.value)} placeholder="Describe what learners will be able to do after completing this module."/></label>:null;
 const moduleOutcomeReview=(nodeId:string)=>f[moduleOutcomeKey(nodeId)]?.trim()?<p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}><strong>Module Outcomes:</strong>{'\n'+f[moduleOutcomeKey(nodeId)]}</p>:null;
 const structureEntries=flattenTree(structureTree(draft,depth));const chosenStructure=structureEntries.find(e=>e.node.id===structureSelection);
 const structureDisabled=uploading||restoring||imageBusy;
 const editableStructure=()=>{const current=(load(tenant).courses||[]).find(r=>r.id===draft.id);if(structureDisabled||saveLock.current||imageLock.current){E('Wait for content processing to finish.');return false}if(current&&(!['Draft','Revision Required'].includes(current.status)||!allow('edit'))){E('This course cannot be edited. Create a revision to change a published course.');return false}return true};
 const selectSyllabus=(value:string)=>{
  if(!editableStructure()||value===f.syllabusId)return;
  if(!value){
   if(!confirm('Remove the syllabus link? Existing digital content will be kept; its prescribed mappings will be cleared.'))return;
   const fields=clearSyllabusPin(f);
   fields.academicSyllabusVersion='';fields.academicApprovalReference='';fields.assessmentAcademicCourse='';
   F({...draft,fields,outcomes:draft.outcomes.filter(o=>!o.id.startsWith(draft.id+':academic:'))});E('');N('Syllabus link removed. Course content retained.');return;
  }
  const source=availableCourseSyllabi(load(tenant)).find(x=>x.syllabus.id===value);
  if(!source||!syllabusChoices.some(x=>x.syllabus.id===value)){E('This syllabus is not available for the selected programme and curriculum.');return;}
  if(f.syllabusId&&!confirm('Link '+source.course.code+' syllabus version '+source.syllabus.version+'? Existing digital content will be retained. Review the resulting prescribed-topic mappings.'))return;
  const next=pinCourseSyllabus(draft,source);
  F({...next,outcomes:f.syllabusId&&f.syllabusId!==value&&f.syllabusCourseId!==source.course.id?draft.outcomes.filter(o=>!o.id.startsWith(draft.id+':academic:')):draft.outcomes});
  E('');N('Published syllabus linked. Use Generate structure or map your existing learning items.');
 };
 const changeAcademicScope=(key:'assessmentProgramme'|'assessmentCurriculum',value:string)=>{
  if(pinnedSyllabus){if(value!==(key==='assessmentProgramme'?pinnedSyllabus.programme.id:pinnedSyllabus.curriculum.id))E('Clear the linked syllabus before changing its programme or curriculum.');return;}
  F({...draft,fields:{...f,[key]:value,...(key==='assessmentProgramme'?{assessmentCurriculum:'',assessmentAcademicCourse:''}:{assessmentAcademicCourse:''})}});E('');
 };
 const prescribedTopicOptions=pinnedSyllabus?[{value:'',label:'Supplementary / not mapped'},...pinnedSyllabus.units.flatMap(u=>u.topics.map(t=>({value:t.id,label:u.name+' — '+t.name})))]:[];
 const mapSyllabusTopic=(node:string,value:string)=>{
  if(!pinnedSyllabus||!editableStructure())return;
  const fields={...f},prefix='syllabusSource:'+node+':';
  for(const key of Object.keys(fields))if(key.startsWith(prefix))delete fields[key];
  if(value&&pinnedSyllabus.units.some(u=>u.topics.some(t=>t.id===value)))writeSyllabusReference(fields,node,pinnedSyllabus,'topic',value);
  F({...draft,fields});E('');
 };
 const applyStructure=(change:StructureChange,message:string)=>{if(!editableStructure()||change.draft===draft)return;const h=structureHistory.current;if(h.past.length&&h.past[h.past.length-1].after!==draft)h.past=[];h.future=[];h.past.push({before:draft,after:change.draft});if(h.past.length>30)h.past.shift();if(change.copiedTopics){const copied=change.copiedTopics;for(const [oldKey,newKey] of copied){if(files.current[oldKey])files.current[newKey]=files.current[oldKey];}SC(old=>{const next={...old};for(const [oldKey,newKey] of copied){if(old[oldKey])next[newKey]=old[oldKey];}return next;});}F(change.draft);SS(change.selected||ROOT);SF(message);E('');N('')};
 const changeStructure=(fn:()=>StructureChange,message:string)=>{try{applyStructure(fn(),message)}catch(e){E(e instanceof Error?e.message:'Unable to update structure.')}};
 const lastUndo=structureHistory.current.past[structureHistory.current.past.length-1];const lastRedo=structureHistory.current.future[structureHistory.current.future.length-1];const canUndoStructure=lastUndo?.after===draft;const canRedoStructure=lastRedo?.before===draft;
 const undoStructure=()=>{if(!editableStructure()||!canUndoStructure)return;const h=structureHistory.current,entry=h.past.pop()!;h.future.push(entry);F(entry.before);SS(ROOT);SF('Structure change undone.');E('')};
 const redoStructure=()=>{if(!editableStructure()||!canRedoStructure)return;const h=structureHistory.current,entry=h.future.pop()!;h.past.push(entry);F(entry.after);SS(ROOT);SF('Structure change restored.');E('')};
 const removeStructure=(key:string,label:string)=>{if(!editableStructure()||!confirm('Delete '+label+' and all nested content? Check external resource dependencies. Linked library files are retained.'))return;changeStructure(()=>deleteNodes(draft,depth,[key]),'Item removed.')};
 const addStructure=(parent:string,category='')=>changeStructure(()=>addNode(draft,depth,parent,names,category),'Item added.');
 const sourceCourses=allow('view')?(data.courses||[]).filter(c=>c.id!==draft.id&&!!c.draftPayload&&!['Deleted','Archived'].includes(c.status)&&((c.template||c.format)==='Academic Course'?'Blank Course':c.template||c.format||'Blank Course')===(f.template||'Blank Course')).map(c=>({id:c.id,label:(c.name||c.code||c.id)+' · '+(c.version||'1.0')})):[];
 const readStructureSource=async(sourceId:string)=>{if(!allow('view'))throw Error('Course view permission is required.');const record=(load(tenant).courses||[]).find(c=>c.id===sourceId&&c.id!==draft.id&&!!c.draftPayload&&!['Deleted','Archived'].includes(c.status));if(!record)throw Error('Source course is unavailable.');const source=await readCourseDraft(record.draftPayload);if(!source)throw Error('The source course has no editable content.');const sf=source.fields;const sourceTemplate=sf.template==='Academic Course'?'Blank Course':sf.template||'Blank Course';if(sourceTemplate!==(f.template||'Blank Course'))throw Error('Use the same course template to reuse structured content.');const sourceNames=hierarchyNames({...sf,template:sourceTemplate});if(JSON.stringify(sourceNames)!==JSON.stringify(names))throw Error('The source structure must use the same hierarchy and level names.');await hydrateLearningDocuments(source.chapters.flatMap(c=>c.lessons.flatMap(l=>l.topics.map(t=>t.document))));return source};

 const unitHours=(d:Draft)=>d.chapters.filter(c=>d.fields['syllabusUnitHours:'+c.id]?.trim()).map(c=>`${c.title}: ${d.fields['syllabusUnitHours:'+c.id]} hours`).join('\n');

 const selectTemplate=(value:string)=>{
  if(value===f.template)return;
  if(f.syllabusId&&!confirm('Changing template will remove the official syllabus link. Existing course content will be retained. Continue?'))return;
  const baseFields=f.syllabusId?clearSyllabusPin({...f,academicSyllabusVersion:'',academicApprovalReference:'',assessmentAcademicCourse:''}):f;
  const templateBase={...baseFields,...(revisedTemplates[value]?{nature:value==='Academic & Curriculum'?(baseFields.nature||'Credit Bearing'):(value==='Custom Template'?(baseFields.nature||'Non-Credit'):'Non-Credit'),deliveryMode:value==='Video Course'||value==='Microlearning'?'Self-paced':value==='Live Masterclass'?'Instructor-led':value==='Blended Learning'?'Blended':baseFields.deliveryMode||''}: {})};
  const nodeIds=new Set(structureEntries.map(item=>item.node.id));const meaningful=Object.entries(f).some(([k,v])=>nodeIds.has(k.split(':')[1])&&!!v.trim())||!!allTopics.length||draft.chapters.some((c,i)=>(c.title!==first+' '+(i+1)&&c.title!=='Content 1')||c.lessons.some((l,j)=>l.title!==(hasLessons?second+' '+(j+1):'Content')))||modules.some((m,i)=>m.title!==names[0]+' '+(i+1));
  if(meaningful){if(value==='Practical & Laboratory'&&depth<3){E('Laboratory courses need at least three hierarchy levels. Keep your current template or change the structure first.');return;}F({...draft,fields:{...hierarchyFields(templateBase,names,format),template:value,templateFlowVersion:'2',templateRevision:revisedTemplates[value]?'3':''}});E('');return;}
  const n=revisedTemplates[value]?.names||defaultTemplateNames(value),nd=n.length;
  const chapters:Draft['chapters']=[{id:id(),title:n[nd===4?1:0]+' 1',lessons:[{id:id(),title:n[nd===4?2:1]+' 1',topics:[]}]}];
  const nf=hierarchyFields({...templateBase,template:value,templateFlowVersion:'2',templateRevision:revisedTemplates[value]?'3':''},n,value==='Blank Course'?'Standard':'Custom');delete nf.structureModules;
  if(nd===4)nf.structureModules=JSON.stringify([{id:id(),title:n[0]+' 1',chapterIds:chapters.map(c=>c.id)}]);
  F({...draft,fields:nf,chapters});E('');
 };
 const changeHierarchy=(v:string,nextNames:string[])=>{
  if(!editableStructure())return;
  const nd=nextNames.length,compatible=(depth>=3&&nd>=3)||depth===nd;const nodeIds=new Set(structureEntries.map(item=>item.node.id));const hasNodeMetadata=Object.entries(f).some(([k,v])=>nodeIds.has(k.split(':')[1])&&!!v.trim());
  if(isLab&&nd<3){E('Laboratory courses need at least an experiment, procedure and task level.');return;}
  if(!compatible&&(hasNodeMetadata||allTopics.length||draft.chapters.some((c,i)=>(c.title!==first+' '+(i+1)&&c.title!=='Content 1')||c.lessons.some((l,j)=>l.title!==(hasLessons?second+' '+(j+1):'Content'))))){E('Remove or relocate existing named sections and content before changing the number of levels.');return;}
  if(detailed&&nd!==4&&modules.length&&!confirm('Remove only the top-level grouping? Nested sections and learning content will be retained.'+(modules.some(m=>f[moduleOutcomeKey(m.id)]?.trim())?' Module outcomes for removed top-level groups will also be removed.':'')))return;
  const nf=hierarchyFields(f,nextNames,v),nfName=nextNames[nd===4?1:0],ns=nd>=3?nextNames[nd===4?2:1]:'Content';
  const chapters:Draft['chapters']=compatible?draft.chapters.map((c,i)=>({...c,title:c.title===first+' '+(i+1)?nfName+' '+(i+1):c.title,lessons:c.lessons.map((l,j)=>({...l,title:l.title===second+' '+(j+1)?ns+' '+(j+1):l.title}))})):nd===1?[{id:id(),title:'Content 1',lessons:[{id:id(),title:'Content',topics:[]}]}]:[];
  if(nd===4)nf.structureModules=JSON.stringify(detailed?modules.map((m,i)=>({...m,title:m.title===names[0]+' '+(i+1)?nextNames[0]+' '+(i+1):m.title})):[{id:id(),title:nextNames[0]+' 1',chapterIds:chapters.map(c=>c.id)}]);else delete nf.structureModules;
  if(detailed&&nd!==4)for(const m of modules)delete nf[moduleOutcomeKey(m.id)];
  applyStructure({draft:{...draft,fields:nf,chapters}},'Structure format updated.');
 };
 const changeFormat=(v:string)=>{if(v!==format&&hierarchyPresets[v])changeHierarchy(v,v==='Custom'?[...names]:hierarchyPresets[v]);};
 const changeCustomDepth=(value:string)=>{const size=Number(value);if(size!==depth&&size>=1&&size<=4)changeHierarchy('Custom',Array.from({length:size},(_,i)=>names[i]||['Section','Activity','Task','Evidence'][i]));};
 const defaultStructureCount=(i:number)=>{if(i!==0)return '1';const unit=f.durationUnit||'';if(unit.toLowerCase()===plural(names[0]).toLowerCase()&&Number.isInteger(Number(f.duration))&&Number(f.duration)>0&&Number(f.duration)<=30)return f.duration;if(names[0]==='Semester'&&Number(f.acrossSemesters)>0&&Number(f.acrossSemesters)<=30)return f.acrossSemesters;return '1';};
 const generateStructure=()=>{
  if(!editableStructure())return;
  if(pinnedSyllabus){
   if(format==='Custom'&&f.structureModeVersion==='2'&&names.some((_,i)=>!f['structureLevel'+(i+1)]?.trim())){E('Enter a name for every hierarchy level.');return;}
   if(allTopics.length){E('Existing content is protected. Map the learning items to prescribed topics instead.');return;}
   if((draft.chapters.length||modules.length)&&!confirm('Generate the prescribed syllabus structure? Existing empty sections and their section metadata will be replaced.'))return;
   changeStructure(()=>({draft:generateFromPinnedSyllabus(draft,pinnedSyllabus,names,format)}),'Official syllabus structure generated. Configure each learning item.');
   return;
  }
  if(format==='Custom'&&f.structureModeVersion==='2'&&names.some((_,i)=>!f['structureLevel'+(i+1)]?.trim())){E('Enter a name for every hierarchy level.');return;}if(allTopics.length){E('Existing content is protected. Add further sections from the structure tree.');return;}
  const counts=names.map((_,i)=>Number(f['structureCount'+(i+1)]??defaultStructureCount(i)));
  if(counts.some(n=>!Number.isInteger(n)||n<1||n>30)||counts.reduce((p,n)=>p*n,1)>300){E('Enter 1–30 items per level, with no more than 300 learning content items in total.');return;}
  if((draft.chapters.length||modules.length)&&!confirm('Generate a new empty structure? Current sections will be replaced.'+(structureEntries.some(e=>f[moduleOutcomeKey(e.node.id)]?.trim())?' Their module outcomes will also be removed.':'')))return;
  const nf=hierarchyFields(f,names,format),oldIds=new Set(structureEntries.map(e=>e.node.id));
  for(const k of Object.keys(nf)){if(oldIds.has(k.split(':')[1]))delete nf[k];}
  delete nf.structureModules;
  const seq=(n:number)=>Array.from({length:n},(_,i)=>i);
  const topics=(n:number)=>seq(n).map(i=>({id:id(),title:names[depth-1]+' '+(i+1),type:'',description:'',duration:'',source:'',file:'',completion:'Manual acknowledgement',required:'Required',config:''}));
  const makeChapter=(ci:number):Draft['chapters'][number]=>({id:id(),title:first+' '+(ci+1),lessons:hasLessons?seq(counts[depth-2]).map(li=>({id:id(),title:second+' '+(li+1),topics:topics(counts[depth-1])})):[{id:id(),title:'Content',topics:topics(counts[depth-1])}]});
  let chapters:Draft['chapters']=[];
  if(depth===4){const newModules=seq(counts[0]).map(mi=>{const children=seq(counts[1]).map(makeChapter);chapters.push(...children);return {id:id(),title:names[0]+' '+(mi+1),chapterIds:children.map(c=>c.id)};});nf.structureModules=JSON.stringify(newModules);}
  else if(depth===1)chapters=[{id:id(),title:'Content 1',lessons:[{id:id(),title:'Content',topics:topics(counts[0])}]}];
  else chapters=seq(counts[0]).map(makeChapter);
  applyStructure({draft:{...draft,fields:nf,chapters}},'Empty structure generated. Configure each learning content item.');
 };

 const validate=(step:number)=>{if(step===5&&f.feedbackEnabled==='Yes'&&!publishedFeedbackSurveys(load(tenant)).some(r=>r.id===f.feedbackSurveyId&&r.version===f.feedbackSurveyVersion))return 'Select an available published feedback survey version.';if(extended){const msg=checkExtra(templateFieldsFor(step));if(msg)return msg;if(step===3){for(const c of draft.chapters){const a=checkExtra(nodeFields(0,c.id));if(a)return a;for(const l of c.lessons){const b=checkExtra(nodeFields(1,l.id));if(b)return b;for(const t of l.topics){const z=checkExtra(nodeFields(2,t.id));if(z)return z;}}}}if(!revised&&f.template==='Blended Learning'){const keys=step===1?['blendClass','blendSelf','blendLive','blendLab']:step===4?['blendTheoryWeight','blendPracticalWeight']:[];if(keys.length&&Math.abs(keys.reduce((n,k)=>n+Number(f[k]),0)-100)>0.000001)return 'Distribution must total 100%.';}if(step===1&&f.template==='Project & Research'&&f.projectMode!=='Individual'&&(!Number.isInteger(Number(f.projectMin))||!Number.isInteger(Number(f.projectMax))||Number(f.projectMin)<1||Number(f.projectMax)<Number(f.projectMin)))return 'Enter valid minimum and maximum team sizes.';if(!revised&&step===1&&f.skillCertificate==='External certification preparation'&&!f.skillReference?.trim())return 'Enter the external certification reference.';if(!revised&&step===4&&f.skillValidity==='Fixed duration'&&!f.skillValidityMonths)return 'Enter certificate validity in months.';}if(isLab){if(step===1&&f.labExpectedHours&&(!Number.isFinite(Number(f.labExpectedHours))||Number(f.labExpectedHours)<=0))return 'Enter positive laboratory hours.';if(step===4&&f.labAttempts&&(!Number.isInteger(Number(f.labAttempts))||Number(f.labAttempts)<1))return 'Enter a positive whole number of practical attempts.';if(step===1&&(!f.labMode||!f.labObjectives?.trim()||!f.labResources?.trim()||!f.labSafety?.trim()))return 'Enter laboratory mode, objectives, resources and safety instructions.';if(step===3&&(!draft.chapters.length||draft.chapters.some(c=>!c.title.trim()||!c.lessons.length||c.lessons.some(l=>!l.title.trim()||!l.topics.length))))return 'Add at least one named experiment, procedure and practical task in each procedure.';if(step===3&&draft.chapters.some(c=>!f['labAim:'+c.id]?.trim()||!f['labMethod:'+c.id]?.trim()||!f['labExpected:'+c.id]?.trim()))return 'Complete aim, procedure and expected result for each experiment.';if(step===4&&(!f.labEvaluation||!f.labEvidence||!f.labRubric?.trim()))return 'Select practical evaluation, evidence and enter evaluation criteria.';if(step===5&&(!f.labSupervision||!f.labAccess||!f.labCompletion))return 'Select laboratory supervision, access and completion requirements.';}if(revised){const conditional=templateFieldsFor(step).filter(([k])=>["v3_2_5_1", "v3_3_5_2", "v3_8_5_4", "v3_9_5_1", "v3_12_5_1", "v3_7_1_10", "v3_7_1_11", "v3_7_5_1", "v3_8_1_9", "v3_11_5_1"].includes(k));for(const [k,label] of conditional)if(!f[k]?.trim())return 'Enter '+label+'.';}if(revised&&step===1&&(!f.category?.trim()||!f.language?.trim()||!f.summary?.trim()||!f.duration||!f.durationUnit||!f.deliveryMode))return 'Complete course category, language, summary, duration and delivery mode.';if(revised&&step===1&&f.template==='Blended Learning'&&['v3_3_1_1','v3_3_1_2','v3_3_1_3'].filter(k=>Number(f[k])>0).length<2)return 'Enter hours for at least two delivery components.';if(step===0&&!f.template)return 'Select a course template.';if(step===1){if(!f.name?.trim()||!f.code?.trim())return 'Enter course full name and code.';if(step2AcademicTemplate&&f.syllabusId&&!pinnedSyllabus)return 'The saved syllabus reference is incomplete. Select its published version again.';
if(step2AcademicTemplate&&!pinnedSyllabus&&academicCourses.some(r=>!isDigitalCourseRecord(r)&&syllabusTitleKey(r.code||'')===syllabusTitleKey(f.code||'')))return 'Select the applicable published syllabus for this prescribed subject in Syllabus version.';
if(courseCodeExists(rows('courses'),draft))return 'Course code already exists.';
if(!f.nature)return 'Select course nature.';if(step2CreditBearing&&(!f.creditFramework||!f.credits?.trim()||!Number.isFinite(Number(f.credits))||Number(f.credits)<=0))return 'Select credit framework and enter positive credits.';if(['duration',...(step2CreditBearing?['credits']:[]),...(step2AcademicMetadata?['lecture','tutorial','practical']:[])].some(k=>f[k]&&(!Number.isFinite(Number(f[k]))||Number(f[k])<0)))return 'Enter valid non-negative numeric values.';if(f.duration&&(!f.durationUnit||Number(f.duration)<=0))return 'Enter a positive duration and unit.';}if(step===3&&format==='Custom'&&names.some((_,i)=>f.structureModeVersion==='2'&&!f['structureLevel'+(i+1)]?.trim()))return 'Enter a name for every hierarchy level.';if(step===3&&allTopics.some(t=>!t.title.trim()||(t.duration!==''&&(!Number.isFinite(Number(t.duration))||Number(t.duration)<0))))return 'Enter a topic title and valid non-negative duration for each topic.';if(step===3&&detailed&&(!modules.length||modules.some(m=>!m.title.trim()||!draft.chapters.some(c=>m.chapterIds.includes(c.id)))))return 'Enter a '+names[0].toLowerCase()+' name and add a '+first.toLowerCase()+' in each section.';if(step===3&&(!allTopics.length||draft.chapters.some(c=>!c.title.trim()||!c.lessons.length||c.lessons.some(l=>!l.title.trim()||!l.topics.length))))return `Add named ${plural(first).toLowerCase()} and at least one ${last.toLowerCase()} in each section.`;if(step===3&&f.template==='Live Masterclass'){for(const item of structureEntries){const prefix=f.template+':'+item.node.id+':';if(f[prefix+'start']&&f[prefix+'end']&&f[prefix+'end']<=f[prefix+'start'])return 'Session end time must be after its start time.';}}if(step===3){const invalid=allTopics.find(t=>contentError(t)||completionRuleError(t));if(invalid)return `${invalid.title||last}: ${contentError(invalid)||completionRuleError(invalid)}`;}if(step===3&&pinnedSyllabus){const coverage=getCourseSyllabusCoverage(draft,pinnedSyllabus,t=>!contentError(t));const missing=coverage.units.flatMap(u=>u.missing);if(missing.length)return 'Configure learning content for every prescribed syllabus topic before continuing. Missing: '+missing.join(', ');}if(step===4&&revisedObjectiveEnabled&&(!draft.outcomes.length||draft.outcomes.some(o=>!o.code.trim()||!o.name.trim()||!allTopics.some(t=>o.mapping[t.id]==='1'))||new Set(draft.outcomes.map(o=>o.code.trim().toLowerCase())).size!==draft.outcomes.length))return 'Add unique learning objectives and map each to at least one learning item.';if(step===4&&useGenericEvaluation&&(!weightsValid||[f.internal,f.external,f.passing].some(v=>v===''||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>100)||outcomes.some(o=>!o.code.trim()||!o.name.trim())))return 'Enter valid assessment percentages totalling 100 and complete outcome details.';if(step===4&&useGenericEvaluation&&new Set(outcomes.map(o=>o.code.trim().toLowerCase())).size!==outcomes.length)return 'Duplicate course outcome codes are not allowed.';if(step===4&&useGenericEvaluation&&externalRule&&(!f.externalPassing?.trim()||!Number.isFinite(Number(f.externalPassing))||Number(f.externalPassing)<0||Number(f.externalPassing)>100||Number(f.external)<=0))return 'Enter a valid external passing percentage and positive external weight.';if(step===4&&useGenericEvaluation&&programme&&curricula.length>1&&!curriculum)return 'Select the applicable curriculum.';if(step===4&&useGenericEvaluation&&hasComponents&&splitScheme&&(components.some(k=>!Number.isFinite(Number(f['assessment'+k]||0))||Number(f['assessment'+k]||0)<0)||Math.abs(componentTotal-Number(f.internal))>0.000001))return 'Internal components must total the internal weight.';if(step===5&&f.pricing==='Subscription'&&!(Number(f.price)>0))return 'Enter a valid subscription price.';return ''};
 const verifiedEditedFiles=new Set<string>();
 const restoreRequiredFiles=async()=>{if(uploading||restoring||imageLock.current){E('Wait for content processing to finish.');return false}for(const t of allTopics){if(!fileTypes[t.type])continue;if(t.file&&files.current[t.id]?.name===t.file&&files.current[t.id].size>0)continue;if(t.file&&t.fileKey){try{const blob=await readPdf(t.fileKey);if(blob.size){files.current[t.id]=new File([blob],t.file,{type:blob.type});continue}}catch{}}const doc=readDocument(t.document);if(['PDF Document','Word Document'].includes(t.type)&&doc?.pdfKey){try{const blob=await readPdf(doc.pdfKey);if(blob.size){verifiedEditedFiles.add(t.id);continue}}catch{}}E((t.title||last)+': Saved learning file is unavailable in this browser. Use Replace File to upload the original again.');return false}refreshFiles(v=>v+1);return true};
 const savePage=async(step=draft.step)=>{const snapshot=draft.step>=4?assessmentSnapshot(step):{...draft,step};if(await saveSharedDraft(false,snapshot,true)){F(snapshot);N('Draft saved successfully. Available in All Courses.');return true}return false};const next=async()=>{if(draft.step===3&&!(await restoreRequiredFiles()))return;const msg=validate(draft.step);E(msg);if(msg)return;await savePage(Math.min(steps.length-1,draft.step+1))};const back=async()=>{if(draft.step>0)await savePage(draft.step-1)};
 const patchTopic=(topicId:string,patch:Partial<Topic>)=>F(d=>d?({...d,chapters:d.chapters.map(c=>({...c,lessons:c.lessons.map(l=>({...l,topics:l.topics.map(t=>t.id===topicId?{...t,...patch}:t)}))}))}):d);

 const contentError=(t:Topic)=>{if(t.type==='H5P'&&!h5pInfo(t.config))return 'Upload and validate the H5P package first.';if(t.type!=='H5P'&&isLearningPackage(t.type)&&!scormInfo(t.config))return 'Upload and validate the learning package first.';if(!t.type)return 'Select a content format.';if(textTypes.includes(t.type)&&!t.source.trim())return 'Enter learning content.';if(t.type==='Digital Textbook'&&t.file&&!files.current[t.id]?.size)return 'Saved textbook is unavailable. Replace the PDF.';if(urlTypes.includes(t.type)&&!(t.type==='Digital Textbook'&&files.current[t.id]?.size)&&!validLearningUrl(t.source))return 'Enter a valid HTTP or HTTPS URL.';if(fileTypes[t.type]&&!verifiedEditedFiles.has(t.id)&&(!t.file||files.current[t.id]?.name!==t.file||!files.current[t.id]?.size))return 'Saved learning file is unavailable. Use Replace File to upload it again.';if(t.type==='Interactive Video'&&!readVideoInteractions(t.config).length)return 'Add at least one video interaction.';if(editorTypes.includes(t.type)&&!readDocument(t.document)?.pdfKey)return 'Save & Confirm the learning document.';if(!fileTypes[t.type]&&!textTypes.includes(t.type)&&!urlTypes.includes(t.type)&&!editorTypes.includes(t.type)&&!t.config.trim())return 'Enter a resource reference.';return ''};
 const syllabusCoverage=pinnedSyllabus?getCourseSyllabusCoverage(draft,pinnedSyllabus,t=>!contentError(t)):undefined;
 const syllabusCoverageView=syllabusCoverage&&pinnedSyllabus?<section className={s.academicConfig}><h3>Syllabus coverage · {syllabusCoverage.percent}%</h3><small>{pinnedSyllabus.course.code} · Syllabus v{pinnedSyllabus.syllabus.version} · Equal unit weighting, based on configured learning content.</small>{syllabusCoverage.units.map(u=><p key={u.id}><strong>{u.name} — {u.status}</strong> · {u.covered}/{u.total} prescribed topics configured{u.missing.length?' · Pending: '+u.missing.join(', '):''}</p>)}<small>{syllabusCoverage.supplementary} supplementary or unmapped learning items. Coverage indicates configured content, not academic approval.</small></section>:null;
 const saveSharedDraft=async(complete=false,snapshot:Draft=draft,keepResume=false)=>{const hiddenKeys=new Set<string>();for(const [template,config] of Object.entries(revisedTemplates))for(const [step,items] of Object.entries(config.fields))for(const [k] of items)if(template!==snapshot.fields.template||!revised||!templateFieldsFor(Number(step)).some(([active])=>active===k))hiddenKeys.add(k);for(const [template,config] of Object.entries(extendedTemplates)){if(template!==snapshot.fields.template||(revised&&template!=='Academic & Curriculum'))for(const items of Object.values(config.fields))for(const [k] of items)hiddenKeys.add(k);}if(!isLab)for(const items of Object.values(labFields))for(const [k] of items)hiddenKeys.add(k);if(!step2AcademicMetadata)for(const k of step2AcademicKeys)hiddenKeys.add(k);if(!step2CreditBearing){hiddenKeys.add('credits');hiddenKeys.add('creditFramework');}if(!academicApplicable)for(const k of ['assessmentProgramme','assessmentCurriculum','assessmentAcademicCourse'])hiddenKeys.add(k);if(!useGenericEvaluation)for(const k of ['internal','external','passing','externalPassing','assessmentScheme','assessmentPassingMode','assessmentInitialRows',...components.map(k=>'assessment'+k)])hiddenKeys.add(k);const validStructureIds=new Set(flattenTree(structureTree(snapshot,depth)).filter(e=>e.node.kind!=='topic').map(e=>e.node.id));const liveNodeIds=new Set(flattenTree(structureTree(snapshot,depth)).map(e=>e.node.id));
const snapshotSyllabus=snapshot.fields.template==='Academic & Curriculum'?readPinnedSyllabus(snapshot.fields):undefined;
const filteredFields=snapshotSyllabus?{...snapshot.fields}:clearSyllabusPin(snapshot.fields);
if(snapshot.fields.template==='Academic & Curriculum'&&snapshot.fields.syllabusId&&!snapshotSyllabus){E('Select a valid published syllabus before saving.');return false;}
if(snapshotSyllabus){
 const validUnitIds=new Set(snapshotSyllabus.units.map(u=>u.id)),validTopicIds=new Set(snapshotSyllabus.units.flatMap(u=>u.topics.map(t=>t.id)));
 for(const k of Object.keys(filteredFields))if(k.startsWith('syllabusSource:')){
  const node=k.split(':')[1],prefix='syllabusSource:'+node+':';
  const valid=filteredFields[prefix+'recordType']==='unit'?validUnitIds.has(syllabusReference(filteredFields,node,snapshotSyllabus,'unit')):validTopicIds.has(syllabusReference(filteredFields,node,snapshotSyllabus));
  if(!liveNodeIds.has(node)||!valid)delete filteredFields[k];
 }
 const coverage=getCourseSyllabusCoverage({...snapshot,fields:filteredFields},snapshotSyllabus,t=>!contentError(t));
 filteredFields.syllabusCoverage=String(coverage.percent);filteredFields.syllabusCoverageDetail=JSON.stringify(coverage);
}for(const k of Object.keys(filteredFields)){const prefix=k.split(':')[0];if((prefix==='moduleOutcomes'&&!validStructureIds.has(k.split(':')[1]))||hiddenKeys.has(k)||(!useGenericEvaluation&&prefix==='bloom')||((prefix in extendedTemplates||prefix in revisedTemplates||prefix==='Practical & Laboratory')&&prefix!==snapshot.fields.template))delete filteredFields[k];}snapshot={...snapshot,fields:filteredFields,outcomes:useGenericEvaluation||revised?snapshot.outcomes:[]};snapshot=normalizeStructure(snapshot,depth);snapshot={...snapshot,fields:hierarchyFields(snapshot.fields,names,format)};const structured=Object.keys(snapshot.fields).some(k=>k.startsWith('syllabusUnitHours:'));if(structured){snapshot={...snapshot,fields:{...snapshot.fields,syllabusHours:unitHours(snapshot)}};}if(saveLock.current)return false;if(imageLock.current||uploading||restoring){E('Wait for content processing to finish.');return false}const latest=load(tenant);const existing=(latest.courses||[]).find(r=>r.id===snapshot.id);if(existing&&!['Draft','Revision Required'].includes(existing.status)){E('This course is no longer a draft.');return false}if(existing&&!allow('edit')){E('Edit permission is required.');return false}const code=(snapshot.fields.code||'').trim();if(courseCodeExists(latest.courses||[],snapshot)){E('Course code already exists.');return false}saveLock.current=true;try{const compact=await compactCourseDocuments(tenant,snapshot);const draftPayload=await storeCourseDraft(tenant,compact);const current=load(tenant);const currentRecord=(current.courses||[]).find(r=>r.id===snapshot.id);
if(complete&&snapshot.fields.feedbackEnabled==='Yes'&&!publishedFeedbackSurveys(current).some(r=>r.id===snapshot.fields.feedbackSurveyId&&r.version===snapshot.fields.feedbackSurveyVersion))throw Error('The selected feedback survey version is no longer available. Select a published survey again.');
if(snapshotSyllabus&&(currentRecord?.syllabusId!==snapshotSyllabus.syllabus.id||currentRecord?.syllabusVersion!==snapshotSyllabus.syllabus.version)){
 const live=availableCourseSyllabi(current).find(x=>x.syllabus.id===snapshotSyllabus.syllabus.id);
 if(!live||live.syllabus.version!==snapshotSyllabus.syllabus.version||live.mapping.id!==snapshotSyllabus.mapping.id||JSON.stringify(live.units)!==JSON.stringify(snapshotSyllabus.units))throw Error('The selected published syllabus changed or is no longer available. Select the applicable version again.');
}if(currentRecord&&!['Draft','Revision Required'].includes(currentRecord.status))throw Error('This course is no longer a draft.');if(courseCodeExists(current.courses||[],snapshot))throw Error('Course code already exists.');const retainedRecord={...existing};for(const k of Object.keys(retainedRecord)){const prefix=k.split(':')[0];if((syllabusPinKeys.includes(k)||prefix==='syllabusSource')&&!(k in snapshot.fields)||hiddenKeys.has(k)||(!useGenericEvaluation&&prefix==='bloom')||((prefix in extendedTemplates||prefix in revisedTemplates||prefix==='Practical & Laboratory')&&prefix!==snapshot.fields.template))delete retainedRecord[k];}if(!snapshot.fields.structureModules)delete retainedRecord.structureModules;for(const k of Object.keys(retainedRecord)){const parts=k.split(':');if((/^(syllabusUnitHours|syllabusUnitObjectives|labAim|labMethod|labExpected|labMaterials|moduleOutcomes):/.test(k)||parts.length>=3&&[...Object.keys(extendedTemplates), 'Practical & Laboratory'].includes(parts[0]))&&!(k in snapshot.fields))delete retainedRecord[k];}const course:RecordRow={...retainedRecord,...snapshot.fields,id:snapshot.id,name:(f.name||'').trim()||'Untitled Course',code,format:f.template||'',status:complete?'Pending Review':(existing?.status==='Revision Required'?'Revision Required':'Draft'),...(complete?{submittedAt:new Date().toISOString(),reviewChecks:'',reviewDecision:'',reviewRemarks:'',approvalRemarks:'',reviewUpdatedAt:new Date().toISOString()}: {}),chapters:String(depth>1?snapshot.chapters.length:0),lessons:String(hasLessons?snapshot.chapters.reduce((n,c)=>n+c.lessons.length,0):0),topics:String(snapshot.chapters.reduce((n,c)=>n+c.lessons.reduce((x,l)=>x+l.topics.length,0),0)),structure:JSON.stringify(compact.chapters),version:existing?.version||snapshot.fields.version||'1.0',credits:step2CreditBearing?f.credits||'':'0',instructor:existing?.instructor||'',draftPayload,draftStep:complete?'':String(snapshot.step+1)};const next:Data={...current,courses:[...(current.courses||[]).filter(r=>r.id!==snapshot.id),course],cos:complete?[...(current.cos||[]),...snapshot.outcomes.filter(o=>!(current.cos||[]).some(r=>r.id===o.id)).map(o=>({id:o.id,course:snapshot.id,code:o.code,name:o.name,status:'Draft'}))]:current.cos||[]};if(complete&&useGenericEvaluation){if(['Blank Course','Practical & Laboratory'].includes(snapshot.fields.template)||extendedTemplates[snapshot.fields.template]){next.cos=next.cos.map(r=>{const o=snapshot.outcomes.find(o=>o.id===r.id&&r.course===snapshot.id);return o?{...r,bloomLevel:snapshot.fields['bloom:'+o.id]??bloomValue(o.id)}:r});}const targetIds=new Set(targets.map(t=>t.id));const mappings=[...(current.mapping||[])];for(const o of snapshot.outcomes){if(!next.cos.some(r=>r.id===o.id&&r.course===snapshot.id))continue;for(const [target,value] of Object.entries(o.mapping)){if(!targetIds.has(target)||!['0','1','2','3'].includes(value))continue;const index=mappings.findIndex(r=>activeRecord(r)&&r.co===o.id&&r.outcome===target);if(index>=0){if(mappings[index].strength!==value)mappings[index]={...mappings[index],strength:value,status:'Draft'};}else if(value!=='0')mappings.push({id:id(),co:o.id,outcome:target,strength:value,status:'Draft'});}}next.mapping=mappings;}if(complete)next.courseReviewHistory=[...(current.courseReviewHistory||[]),{id:id(),course:snapshot.id,version:course.version,action:existing?.status==='Revision Required'?'Course Resubmitted':'Course Submitted for Review',status:'Pending Review',actor:session.email,date:new Date().toISOString()}];save(tenant,next);if(keepResume)localStorage.setItem(key,draftPayload);D(next);E('');return true}catch(err){E('Unable to save draft: '+(err instanceof Error?err.message:String(err)));return false}finally{saveLock.current=false}};
 const publish=async()=>{if(!(await restoreRequiredFiles())){F({...draft,step:3});return}for(let i=0;i<steps.length-1;i++){const msg=validate(i);if(msg){F({...draft,step:i});E(msg);return}}if(!allow('create')){E('Course creation permission is required.');return}if(await saveSharedDraft(true,assessmentSnapshot())){localStorage.removeItem(key);router.push('/course-management/all-courses')}};
 const editorTopic=allTopics.find(t=>t.id===editingEditor);if(editorTopic){const initial=readDocument(editorTopic.document);if(editorTopic.document&&!initial)return <main>Saved learning content is unavailable. <button onClick={()=>EE('')}>Back</button></main>;const saveDoc=async(value:TextEditorValue,pdf?:Blob)=>{const saved:SavedDocument={...value};if(pdf){saved.pdfKey=`${tenant}:${draft.id}:${editorTopic.id}:${id()}`;saved.pdfName=(editorTopic.title.trim()||value.title||'Learning content').replace(/[\\/:*?"<>|]/g,'-')+'.pdf';await storePdf(saved.pdfKey,pdf)}const serialized=await storeLearningDocument(`${tenant}:${draft.id}:${editorTopic.id}:${id()}`,saved);const d={...draft,chapters:draft.chapters.map(c=>({...c,lessons:c.lessons.map(l=>({...l,topics:l.topics.map(t=>t.id===editorTopic.id?{...t,document:serialized}:t)}))}))};if(!await saveSharedDraft(false,d,true))throw Error('Course draft could not be saved. Wait for processing to finish or check browser storage.');F(d)};return <TextEditor key={editorTopic.id} documentId={`${tenant}:${draft.id}:${editorTopic.id}`} initialTitle={initial?.title||editorTopic.title} initialContent={initial?.document??(files.current[editorTopic.id]?{type:"doc",content:[{type:"paragraph"}]}:undefined)} initialImportFile={initial?undefined:files.current[editorTopic.id]} markdownMode={editorTopic.type==="Markdown"} initialMarkdown={initial?.markdown} richHtmlMode={editorTopic.type==="Rich HTML5"} initialRichHtml={initial?.richHtml} generatePdfOnConfirm onSave={(v:TextEditorValue)=>saveDoc(v)} onConfirm={async(v:TextEditorValue,pdf?:Blob)=>{if(!pdf)throw Error('PDF generation failed');await saveDoc(v,pdf);EE('')}} onBack={()=>EE('')}/>}
 const nav=(k:string)=>router.push(k==='createCourse'?'/course-management/create-course':k==='courses'?'/course-management/all-courses':k==='catalogue'?'/course-management/catalogue':`/course-management?tab=${encodeURIComponent(k)}`);const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};
 const renderChapters=(chapterRows:Draft["chapters"]) => <>{chapterRows.map((c,ci)=><section className={s.chapterBox} key={c.id} id={depth>1?'structure-node-'+c.id:undefined} tabIndex={depth>1?-1:undefined} data-tree-selected={depth>1&&structureSelection===c.id}><details className={s.hierarchyFold} data-level="chapter" open><summary>{depth>1?`${first} ${ci+1} · ${c.title||"Untitled"}`:"Content"}</summary><div className={s.hierarchyBody}>{depth>1&&<><div className={s.chapterLine}><input aria-label={`${first} name`} placeholder={`${first} name`} value={c.title} onChange={e=>F({...draft,chapters:draft.chapters.map(x=>x.id===c.id?{...x,title:e.target.value}:x)})}/><button onClick={()=>removeStructure(c.id,first)}> <StructureIcon name="trash"/> Remove</button></div>{moduleOutcomeEditor(first,c.id)}{extended&&nodeFields(0,c.id).length>0&&extraFields(nodeFields(0,c.id))}{isLab&&<div className={s.syllabusGrid}>{[["labAim:","Experiment aim *"],["labMethod:","Procedure / instructions *"],["labExpected:","Expected result *"],["labMaterials:","Experiment resources"]].map(([prefix,label])=><div key={prefix} className={s.syllabusWide}><label>{label}<LabAutoTextarea value={f[prefix+c.id]||""} onChange={v=>set(prefix+c.id,v)}/></label></div>)}</div>}{(isLab||f.academicLevel)&&<div className={s.unitSyllabusGrid}><label>{first} teaching hours<input type="number" min={0} step="any" value={f['syllabusUnitHours:'+c.id]||''} onChange={e=>{const v=e.target.value;if(v===''||Number.isFinite(Number(v))&&Number(v)>=0)set('syllabusUnitHours:'+c.id,v)}}/></label><label>{first} learning objectives{isLab?<LabAutoTextarea value={f['syllabusUnitObjectives:'+c.id]||''} onChange={v=>set('syllabusUnitObjectives:'+c.id,v)}/>:<textarea rows={2} value={f['syllabusUnitObjectives:'+c.id]||''} onChange={e=>set('syllabusUnitObjectives:'+c.id,e.target.value)}/>}</label></div>}</>}{c.lessons.map((l,li)=><section className={s.structureLesson} key={l.id} id={hasLessons?'structure-node-'+l.id:undefined} tabIndex={hasLessons?-1:undefined} data-tree-selected={hasLessons&&structureSelection===l.id}><details className={s.hierarchyFold} data-level="lesson" open><summary>{hasLessons?`${second} ${li+1} · ${l.title||"Untitled"}`:"Learning items"}</summary><div className={s.hierarchyBody}>{hasLessons&&<><div className={s.lessonLine}><input aria-label={`${second} name`} placeholder={`${second} name`} value={l.title} onChange={e=>F({...draft,chapters:draft.chapters.map(x=>({...x,lessons:x.lessons.map(y=>y.id===l.id?{...y,title:e.target.value}:y)}))})}/><button onClick={()=>removeStructure(l.id,second)}><StructureIcon name="trash"/> Remove</button></div>{moduleOutcomeEditor(second,l.id)}</>}{extended&&nodeFields(1,l.id).length>0&&extraFields(nodeFields(1,l.id))}{l.topics.map((t,ti)=>{const category=topicCategories[t.id]??Object.keys(groups).find(g=>groups[g].includes(t.type))??'';return <div className={s.inlineTopic} key={t.id} id={'structure-node-'+t.id} tabIndex={-1} data-tree-selected={structureSelection===t.id}><details className={s.hierarchyFold} data-level="topic" open><summary>{last} {ti+1} · {t.title||"Untitled"}</summary><div className={s.hierarchyBody}><div className={s.row}><strong>Topic details</strong><button type="button" className={s.topicRemove} aria-label={'Remove '+last} onClick={()=>removeStructure(t.id,last)}><StructureIcon name="trash"/></button></div><div className={s.topicFields}><label>{last} title *<input value={t.title} onChange={e=>patchTopic(t.id,{title:e.target.value})}/></label><label className={s.topicDescription}>Description<textarea rows={2} value={t.description} onChange={e=>patchTopic(t.id,{description:e.target.value})}/></label><label className={s.inlineDuration}>Duration (minutes)<input type="number" min={0} value={t.duration} onChange={e=>patchTopic(t.id,{duration:e.target.value})}/></label><TopicCompletionFields topic={t} onChange={patch=>patchTopic(t.id,patch)}/><label>Required / Optional<Drop value={t.required} options={opts(['Required','Optional'])} onChange={v=>patchTopic(t.id,{required:v})}/></label>{pinnedSyllabus&&<label>Prescribed syllabus topic<Drop value={syllabusReference(f,t.id,pinnedSyllabus)} options={prescribedTopicOptions} onChange={v=>mapSyllabusTopic(t.id,v)}/></label>}</div>{extended&&nodeFields(2,t.id).length>0&&extraFields(nodeFields(2,t.id))}<div className={s.inlineContent}><details className={s.hierarchyFold} data-level="content" open><summary>{isLab?"Practical Task Content":"Learning Content"}</summary><div className={s.hierarchyBody}><CompactLearningContent topic={t} category={category} busy={uploading||restoring} onPreview={()=>{const msg=contentError(t);if(msg)E(msg);else{E('');if(t.type==='Interactive Video')VRM('preview');PV(t)}}} onRemove={()=>{if(confirm('Remove learning content from this topic?')){delete files.current[t.id];SC(x=>({...x,[t.id]:''}));patchTopic(t.id,{type:'',source:'',file:'',config:'',document:undefined,fileKey:undefined,...completionForNewFormat('')});E('')}}}><ContentFormatPicker libraryOptions={[{value:"",label:"Select existing resource"},...resources(load(tenant)).filter(r=>r.status==='Published'&&accessible(r,(load(tenant).users||[]).find(u=>u.email===session.email)?.id||session.email,(load(tenant).users||[]).find(u=>u.email===session.email)?.department||'',isAdmin(session))).map(r=>({value:r.id,label:`${r.title} · ${r.topic.type}`}))]} onLibrary={async v=>{const latest=load(tenant);const u=(latest.users||[]).find(x=>x.email===session.email);const r=resources(latest).find(x=>x.id===v&&x.status==='Published'&&accessible(x,u?.id||session.email,u?.department||u?.scope||'',isAdmin(session)));if(!r)return;try{await hydrateLearningDocuments([r.topic.document]);let libraryFile:File|undefined;if(r.topic.fileKey){const blob=await readPdf(r.topic.fileKey);libraryFile=new File([blob],r.topic.file,{type:blob.type})}let libraryConfig=r.topic.config;if(r.topic.type==='H5P'){if(!libraryFile)throw Error('Saved H5P package is unavailable. Upload the package again.');libraryConfig=JSON.stringify({h5p:await prepareH5PUpload(libraryFile)})}if(libraryFile)files.current[t.id]=libraryFile;else delete files.current[t.id];SC(x=>({...x,[t.id]:Object.keys(groups).find(g=>groups[g].includes(r.topic.type))||''}));patchTopic(t.id,{type:r.topic.type,source:r.topic.source,file:r.topic.file,fileKey:r.topic.fileKey,document:r.topic.document,config:libraryConfig,...completionForLibrary(r.topic,t)});E('')}catch(err){E(err instanceof Error?err.message:'Library resource unavailable in this browser.')}}} category={category} value={t.type} onSelect={(group,v)=>{SC(x=>({...x,[t.id]:group}));if(v!==t.type){delete files.current[t.id];patchTopic(t.id,{type:v,source:'',file:'',config:'',document:undefined,fileKey:undefined,...completionForNewFormat(v)});E('')}}}/>{(fileTypes[t.type]||t.type==='Digital Textbook')&&<div className={s.pdfUpload}><span>Upload {t.type}{t.type==='Digital Textbook'?' (PDF, optional if URL provided)':' *'}</span>{t.file&&<div className={s.savedDocument}><div className={s.documentIdentity}><StructureIcon name="file"/><div><strong>{t.file}</strong><small>{t.type} · {files.current[t.id]?`${(files.current[t.id].size/1024).toFixed(1)} KB · Saved in this browser`:'File unavailable — select again'}</small></div></div><div className={s.documentActions}><button type="button" disabled={restoring||uploading} onClick={()=>{if(t.type==='Interactive Video')VRM(readVideoInteractions(t.config).length?'preview':'author');PV(t)}}><StructureIcon name="open"/> Review</button>{t.type==='Interactive Video'&&<button type="button" disabled={restoring||uploading||!files.current[t.id]} onClick={()=>{VRM('author');PV(t)}}>{readVideoInteractions(t.config).length?'Edit Interactions':'Add Interaction'}</button>}{/\.(pdf|docx)$/i.test(t.file)&&<button type="button" disabled={restoring||uploading} onClick={async()=>{if(!files.current[t.id]){E("Original file unavailable. Please replace it.");return}if(await persist(draft))EE(t.id)}}>Edit</button>}<button type="button" disabled={!files.current[t.id]} onClick={()=>{const file=files.current[t.id];if(!file)return;const u=URL.createObjectURL(file);const a=document.createElement('a');a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}}>Download</button><button type="button" onClick={()=>{if(confirm('Remove this learning file?')){delete files.current[t.id];patchTopic(t.id,{file:'',fileKey:undefined,document:undefined,...(t.type==='H5P'||isLearningPackage(t.type)?{config:''}:t.type==='Interactive Video'?{config:videoInteractionsConfig(t.config,[])}:{})});E('')}}}><StructureIcon name="trash"/> Remove</button></div></div>}<label className={s.pdfChoose}>{t.file?'Replace File':'Choose File'}<input key={t.type} type="file" aria-label={t.file?'Replace learning file':'Choose learning file'} accept={t.type==='Digital Textbook'?'.pdf':fileTypes[t.type]} disabled={uploading||restoring} onChange={async e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;const allowed=(t.type==='Digital Textbook'?'.pdf':fileTypes[t.type]).split(',').some(ext=>file.name.toLowerCase().endsWith(ext.trim().toLowerCase()));if(!allowed||!file.size||file.size>(t.type==='Digital Textbook'?80:20)*1024*1024){E(t.type==='Digital Textbook'?'Choose a non-empty PDF up to 80 MB.':'Choose a non-empty accepted file up to 20 MB.');return}if(t.type==='Interactive Video'&&readVideoInteractions(t.config).length&&!confirm('Replacing the video will reset its saved interactions. Continue?'))return;SU(true);try{const fileKey=`${tenant}:${draft.id}:${t.id}:${id()}`;const prepared=t.type!=='H5P'&&isLearningPackage(t.type)?await prepareScormUpload(file,t.type):undefined;const h5p=t.type==='H5P'?await prepareH5PUpload(file):undefined;if(t.type==='Interactive HTML5')await html5Archive(file);if(t.type==='Simulation')await simulationDocument(file);if(immersiveZipType(t.type))await immersivePackageDocument(file,t.type);if(immersiveModelType(t.type))await validateImmersiveModel(file,t.type);await storePdf(fileKey,file);files.current[t.id]=file;patchTopic(t.id,{file:file.name,fileKey,document:undefined,...(h5p?{config:JSON.stringify({h5p})}:prepared?{config:JSON.stringify({scorm:prepared})}:t.type==='Interactive Video'?{config:videoInteractionsConfig(t.config,[])}:{})});E('')}catch(err){E(err instanceof Error?err.message:'Unable to store file in this browser.')}finally{SU(false)}}}/></label><small>Accepted: {t.type==='Digital Textbook'?'.pdf':fileTypes[t.type]} · Maximum {t.type==='Digital Textbook'?80:20} MB</small>{t.type==='H5P'?(h5pInfo(t.config)?<div className={s.h5pPackageStatus}><strong>H5P structure validated</strong><small>Main library: {h5pInfo(t.config)?.mainLibrary}</small><small>Compatible H5P runtime required for interactive playback.</small></div>:<small>Upload a .h5p package containing h5p.json and content/content.json.</small>):isLearningPackage(t.type)&&scormInfo(t.config)?<div className={s.scormStatus}><strong>Package prepared · Ready to launch</strong><small>Manifest: {scormInfo(t.config)?.manifest}</small><small>Version: {scormInfo(t.config)?.version}</small><small>Launch: {scormInfo(t.config)?.launch}</small><small>Learning objects: {scormInfo(t.config)?.items.length}</small></div>:t.type==='Interactive Video'?<small>{readVideoInteractions(t.config).length} saved interactions · Add questions or hotspots after uploading your video.</small>:t.type==='Simulation'?<small>Simulation ZIP must contain an index.html launch page. Review to run the experiment.</small>:t.type==='Interactive HTML5'?<small>HTML5 ZIP must contain an index.html launch page.</small>:immersiveZipType(t.type)?<small>Upload a self-contained browser-based XR ZIP with index.html. Review to launch the experience.</small>:immersiveModelType(t.type)?<small>Use a self-contained GLB (recommended) or an accepted model format. Review to inspect the model.</small>:packageTypes.includes(t.type)&&<small>Package runtime required.</small>}</div>}{textTypes.includes(t.type)&&<label>Learning content *<textarea value={t.source} onChange={e=>patchTopic(t.id,{source:e.target.value})}/></label>}{urlTypes.includes(t.type)&&<label>Content URL {t.type==='Digital Textbook'?'(optional if PDF uploaded)':'*'}<input type="url" value={t.source} onChange={e=>patchTopic(t.id,{source:e.target.value})}/></label>}{urlTypes.includes(t.type)&&validLearningUrl(t.source)&&<div className={s.savedDocument}><div className={s.documentIdentity}><StructureIcon name="file"/><div style={{minWidth:0}}><strong>{t.title||t.type}</strong><small style={{overflowWrap:"anywhere"}}>{t.source}</small></div></div><div className={s.documentActions}><button type="button" onClick={()=>PV(t)}><StructureIcon name="open"/> Review</button></div></div>}{editorTypes.includes(t.type)&&<>{t.document?<div className={s.savedDocument}><div className={s.documentIdentity}><StructureIcon name="file"/><div><strong>{readDocument(t.document)?.pdfName||readDocument(t.document)?.title||'Learning document'}</strong><small>{readDocument(t.document)?.pdfKey?'PDF saved in this browser':'Editable draft — confirmation required'}</small></div></div><div className={s.documentActions}>{readDocument(t.document)?.pdfKey&&<><button type="button" onClick={()=>PV(t)}><StructureIcon name="open"/> Review</button><button type="button" onClick={async()=>{try{const doc=readDocument(t.document);if(!doc?.pdfKey)return;const url=URL.createObjectURL(await readPdf(doc.pdfKey));const a=document.createElement('a');a.href=url;a.download=doc.pdfName||'Learning content.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch{E('Saved PDF unavailable. Reopen and confirm the document.')}}}>Download PDF</button></>}<button type="button" onClick={async()=>{if(await persist(draft))EE(t.id)}}>Edit</button><button type="button" onClick={()=>{if(confirm('Remove learning document from this topic?'))patchTopic(t.id,{document:undefined})}}><StructureIcon name="trash"/> Remove</button></div></div>:<button type="button" onClick={async()=>{if(await persist(draft))EE(t.id)}}>Create Content</button>}</>}{t.type&&!fileTypes[t.type]&&!textTypes.includes(t.type)&&!urlTypes.includes(t.type)&&!editorTypes.includes(t.type)&&<><label>Configuration / resource reference *<textarea value={t.config} onChange={e=>patchTopic(t.id,{config:e.target.value})}/></label>{moduleRoutes[t.type]&&<button type="button" onClick={async()=>{if(await saveSharedDraft()){const returnTo=`/course-management/create-course?draft=${encodeURIComponent(draft.id)}`;const query=new URLSearchParams({returnTo,courseId:draft.id,topicId:t.id});router.push(`${moduleRoutes[t.type]}?${query}`)}}}>Create in {t.type}</button>}<small>Requires connected runtime or module. Enter an existing resource reference only; automatic return and synchronization require integration.</small></>}{t.type&&!urlTypes.includes(t.type)&&!fileTypes[t.type]&&!editorTypes.includes(t.type)&&<button type="button" onClick={()=>{const msg=contentError(t);if(msg)E(msg);else{E('');PV(t)}}}>Preview Content</button>}</CompactLearningContent></div></details></div><HierarchyAdd/></div></details></div>})}<HierarchyAdd child={last} onAdd={()=>addStructure(depth===1?ROOT:hasLessons?l.id:c.id)}/></div></details></section>)}{hasLessons&&<HierarchyAdd child={second} onAdd={()=>addStructure(c.id)}/>}</div></details></section>)}</>;
 let body:ReactNode;switch(draft.step){case 0:body=<><p>Choose a template suitable for your learning requirements.</p><div className={s.templateGrid}>{f.template&&!courseTemplates.some(t=>t.value===f.template)&&!creationTools.some(t=>t.value===f.template)&&<p className={s.extendedNotice}>Existing template: {f.template}. Select a new template only to convert this course.</p>}{courseTemplates.map(t=><button type="button" key={t.value} aria-pressed={f.template===t.value} className={`${s.templateCard} ${f.template===t.value?s.selectedTemplate:''}`} onClick={()=>selectTemplate(t.value)}><span className={s.templateCardTop}><span className={s.templateIcon}><TemplateIcon name={t.icon}/></span>{f.template===t.value&&<span className={s.templateTick} aria-hidden="true">✓</span>}</span><strong>{t.label}</strong><small>{t.description}</small></button>)}</div><section className={s.creationTools}><h3>Upload or import</h3><div className={s.creationToolGrid}>{creationTools.filter(t=>t.value!=='AI Generated').map(t=><button type="button" key={t.value} aria-pressed={f.template===t.value} onClick={()=>selectTemplate(t.value)}><TemplateIcon name={t.icon}/><span>{t.label}</span>{f.template===t.value&&<span className={s.templateTick} aria-hidden="true">✓</span>}</button>)}</div></section></>;break;case 1:{const primaryFields=<>{field('name','Course Full Name *')}{field('code','Course Code *')}{field('erp',step2AcademicMetadata?'Course ID (SIS / ERP)':'Course ID (optional)')}{categoryNames.length?field('category','Course Category','text',opts(['',...categoryNames])):field('category','Course Category (enter category name)')}{field('courseType','Course Type','text',opts(['','Theory','Practical','Theory + Practical','Project','Internship','Seminar','Workshop','Research']))}{field('nature','Course Nature *','text',opts(['','Credit Bearing','Non-Credit']))}{step2CreditBearing&&<>{field('creditFramework','Credit Framework *','text',recordOptions(rows('credits')))}{field('credits','Credits *','number')}</>}{step2AcademicMetadata&&<>{field('academicLevel','Academic Level','text',opts(['','Certificate','Diploma','UG','PG','PG Diploma','Doctoral','Multiple Levels','Not Applicable']))}{field('lecture','Lecture hrs / week (L)','number')}{field('tutorial','Tutorial hrs / Week (T)','number')}{field('practical','Practical hrs / Week (P)','number')}</>}{field('duration','Total Duration','number')}{field('durationUnit','Duration Unit','text',opts(['','Minutes','Hours','Days','Weeks','Months']))}{step2AcademicMetadata&&field('acrossSemesters','Across Semesters','text',opts(['','1','2','3','4','5','6','7','8','Not Applicable']))}{field('level','Level','text',opts(['','Beginner','Intermediate','Advanced','All Levels']))}{field('language','Language','text',opts(['','English','Hindi','Kannada','Tamil','Telugu','Other']))}{field('deliveryMode','Delivery Mode','text',opts(['','Self-paced','Instructor-led','Blended','Flexible']))}{field('prerequisites','Prerequisites') }<label key="tags">Tags<div className={s.tagField}>{(f.tags||'').split(',').filter(Boolean).map(t=><button type="button" key={t} onClick={()=>set('tags',(f.tags||'').split(',').filter(x=>x!==t).join(','))} aria-label={`Remove tag ${t}`}><span>{t}</span><span className={s.tagIcon} aria-hidden="true">×</span></button>)}<input aria-label="New tag" value={tagInput} onChange={e=>ST(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(tagInput.trim()){set('tags',Array.from(new Set([...(f.tags||'').split(',').filter(Boolean),tagInput.trim().replace(/,/g,' ')])).join(','));ST('')}}}}/><button type="button" aria-label="Add tag" onClick={()=>{if(tagInput.trim()){set('tags',Array.from(new Set([...(f.tags||'').split(',').filter(Boolean),tagInput.trim().replace(/,/g,' ')])).join(','));ST('')}}} className={s.addTag}><span className={s.tagIcon} aria-hidden="true">+</span></button></div></label><label key="version">Course Version<input readOnly value="1.0"/></label><label key="summary" className={s.metadataWide}>Course Summary<Summary value={f.summary||''} onChange={v=>set('summary',v)}/></label></>;const primaryNodes=orderedMetadata('main',primaryFields);const summaryAtEnd=String(primaryNodes[primaryNodes.length-1]?.key)==='summary';body=<>{metadataToolbar}{metadataGrid('main',s.metaGrid,primaryFields,summaryAtEnd?'summary':undefined)}{extraPanel(1)}{step2AcademicTemplate&&(publishedSyllabi.length>0||!!academicCourse&&!isDigitalCourseRecord(academicCourse))&&!syllabusChoices.length&&!pinnedSyllabus&&<p className={s.extendedNotice}>No published syllabus matches the selected programme and curriculum.</p>}{step2AcademicTemplate&&<section className={s.ownershipSection}><h2>Programme & curriculum</h2>{metadataGrid('programme',s.extendedGrid,<><label key="assessmentProgramme">Programme<Drop value={programme?.id||''} options={recordOptions(programmes)} onChange={v=>changeAcademicScope('assessmentProgramme',v)}/></label><label key="assessmentCurriculum">Curriculum<Drop value={curriculum?.id||''} options={recordOptions(curricula)} onChange={v=>changeAcademicScope('assessmentCurriculum',v)}/></label></>)}</section>}{summaryAtEnd&&metadataItem('main',primaryNodes[primaryNodes.length-1],primaryNodes.map(node=>String(node.key)))}<div className={s.durationSummary}>Duration Summary : <strong>{f.duration||'—'} {f.durationUnit||''} Course{step2AcademicMetadata&&f.acrossSemesters&&f.acrossSemesters!=='Not Applicable'?`, ${f.acrossSemesters} semester(s)`:''}{step2CreditBearing?`, ${f.credits||'—'} credits`:f.nature==='Non-Credit'?', Non-credit':''}</strong></div></>;break;}case 2:body=<><div className={s.visualGrid}>{imageField('banner','Course Image (banner)','1600 × 600 px, JPG or PNG')}{imageField('thumbnail','Thumbnail','800 × 450 px (16:9), JPG or PNG')}<label>Card Colour (if no thumbnail)<div className={s.swatches}>{['#374151','#2A7308','#B51D35','#2D4CC8','#67096E','#E91E63','#C05512'].map(c=><button type="button" key={c} style={{backgroundColor:c}} aria-label={`Card colour ${c}`} aria-pressed={f.color===c} onClick={()=>set('color',c)}/>)}</div></label><label>Card Badge<Drop value={f.badge||'None'} options={opts(['None','New','Featured','Popular','Recommended','Certificate'])} onChange={v=>set('badge',v)}/></label></div><div className={s.visualGrid}><div className={s.visualField}><span>Card Preview</span><div className={s.previewFrame}><article className={s.previewCard}><div className={s.previewCover} style={{backgroundColor:f.color||'#2D4CC8'}}>{f.thumbnail&&<img src={f.thumbnail} alt="Course thumbnail"/>}<div><span>{f.code||'[CODE]'}</span><h2>{f.name||'[Course Name]'}</h2></div></div><div className={s.previewInfo}><span className={s.previewPrice}>{f.pricing||'Free'}{f.badge&&f.badge!=='None'?` · ${f.badge}`:''}</span><strong>{f.name||'[Course Name]'}</strong><small>◷ {f.duration||'—'} {f.durationUnit||'Hours'}{step2AcademicMetadata&&f.acrossSemesters&&f.acrossSemesters!=='Not Applicable'?` · ${f.acrossSemesters} semester(s)`:''}</small><small>{detailed&& (modules.length+' '+plural(names[0])+' | ')}{depth>1&&(draft.chapters.length+' '+plural(first)+' | ')}{hasLessons&&(lessons.length+' '+plural(second)+' | ')}{allTopics.length} {plural(last)}</small>{isLab&&f.labMode&&<small>Laboratory mode: {f.labMode}</small>}</div></article></div></div><div className={s.visualField}><span>Course Banner</span><div className={s.previewFrame}><article className={s.previewCard} style={{borderTop:`6px solid ${f.color||'#2D4CC8'}`}}>{f.banner&&<img className={s.bannerImage} src={f.banner} alt="Course banner"/>}<div className={s.previewInfo}><small>{f.code||'[CODE]'}</small><h2 style={{color:f.color||'#2D4CC8'}}>{f.name||'[Course Name]'}</h2><small>◷ {f.duration||'—'} {f.durationUnit||'Hours'}{step2AcademicMetadata&&f.acrossSemesters&&f.acrossSemesters!=='Not Applicable'?` · ${f.acrossSemesters} semester(s)`:''}</small>{isLab&&<small>{f.labMode||"Laboratory"}{f.practical?` | ${f.practical} practical hrs / week`:""}</small>}<div className={s.previewBadges}><span>{f.pricing||'Free'}</span><span>Draft</span></div><button type="button" disabled>Enrol now</button></div></article></div></div></div>{imageBusy&&<p role="status">Preparing image…</p>}</>;break;case 3:body=<><div className={s.structureHeader} id="structure-root-editor" tabIndex={-1}><div><h2>{isLab?"Experiments & Practical Tasks":extended?.steps[3]||"Course Structure"}</h2><p>{detailed&&`${modules.length} ${plural(names[0])} · `}{depth>1&&`${draft.chapters.length} ${plural(first)} · `}{hasLessons&&`${lessons.length} ${plural(second)} · `}{allTopics.length} {plural(last)}{!allTopics.length?` · No ${plural(last)} Yet`:''}</p></div><div className={s.structureActions}><button type="button" className={s.jumpTree} onClick={()=>{document.getElementById("course-structure-reference")?.scrollIntoView({behavior:"smooth",block:"start"});document.getElementById("course-structure-reference")?.querySelector("button")?.focus({preventScroll:true})}}>Structure Tree ↑</button>{detailed?<button onClick={()=>addStructure(ROOT)}>＋ Add {names[0]}</button>:depth>1&&<button onClick={()=>addStructure(ROOT)}>＋ Add {first}</button>}</div></div>{syllabusCoverageView}<section className={s.templateStructureConfig}>
 <h3>Configure course structure</h3>
 <div className={s.templateStructureControls}>
  <label>Structure format<Drop value={format} options={Object.keys(hierarchyPresets).map(v=>({value:v,label:hierarchyLabels[v]||v}))} onChange={changeFormat}/></label>
  {format==='Custom'&&<label>Number of levels<Drop value={String(depth)} options={opts(isLab?['3','4']:['1','2','3','4'])} onChange={changeCustomDepth}/></label>}
 </div>
 {format==='Custom'&&<div className={s.templateStructureControls}>{names.map((name,i)=><label key={i}>Level {i+1} name<input maxLength={40} value={f.structureModeVersion==='2'?(f['structureLevel'+(i+1)]??name):name} onChange={e=>F({...draft,fields:{...hierarchyFields(f,names,'Custom'),['structureLevel'+(i+1)]:e.target.value}})}/></label>)}</div>}
 <div className={s.templateHierarchyPreview}>Course › {names.join(' › ')}</div>
 <details className={s.structureGenerator}>
 <summary>{pinnedSyllabus?'Generate prescribed syllabus structure':'Generate empty structure'}</summary>
 {!pinnedSyllabus&&<div className={s.templateStructureControls}>{names.map((name,i)=><label key={i}>{plural(name)}{i>0?' per '+names[i-1].toLowerCase():''}<input type="number" min={1} max={30} step={1} value={f['structureCount'+(i+1)]??defaultStructureCount(i)} onChange={e=>set('structureCount'+(i+1),e.target.value)}/></label>)}</div>}
 <div className={s.structureGeneratorFooter}><small>{pinnedSyllabus?'Uses the linked official units and topics; existing learning content is never overwritten.':'Creates empty sections and learning items; existing content is never overwritten.'}</small><button type="button" disabled={structureDisabled||allTopics.length>0} onClick={generateStructure}>Generate structure</button></div>
 {allTopics.length>0&&<small>Existing learning items are protected. Use the structure tree to add more.</small>}
 </details>
 </section><div className={s.structurePath}>Course › {names.map(plural).join(" › ")} · Library items stay linked, not copied.</div>{!detailed&&!draft.chapters.length&&<div className={s.structureEmpty}>No {plural(first).toLowerCase()} yet. <button onClick={()=>addStructure(ROOT)}>Add {depth===1?"Content":first}.</button></div>}{detailed?modules.map((m,mi)=><section className={s.moduleBox} key={m.id} id={'structure-node-'+m.id} tabIndex={-1} data-tree-selected={structureSelection===m.id}><details className={s.hierarchyFold} data-level="module" open><summary>{names[0]} {mi+1} · {m.title||"Untitled"}</summary><div className={s.hierarchyBody}><label>{names[0]} {mi+1} name *<input value={m.title} onChange={e=>setModules(modules.map(x=>x.id===m.id?{...x,title:e.target.value}:x))}/></label><div className={s.moduleActions}><button type="button" onClick={()=>removeStructure(m.id,names[0])}><StructureIcon name="trash"/> Remove</button></div>{moduleOutcomeEditor(names[0],m.id)}{renderChapters(m.chapterIds.flatMap(key=>{const c=draft.chapters.find(x=>x.id===key);return c?[c]:[]}))}<HierarchyAdd child={first} onAdd={()=>addStructure(m.id)}/></div></details></section>):renderChapters(draft.chapters)}</>;break;case 4:body=<div className={s.assessmentStep}>{extraPanel(4)}{revisedObjectivePanel()}{isLab&&labPanel(4,"Practical evaluation requirements")}{useGenericEvaluation&&<>{academicApplicable&&<section className={s.academicConfig}><h3>Applicable Academic Configuration</h3><div className={s.assessmentGrid}><label>Programme<Drop value={programme?.id||''} options={recordOptions(programmes)} onChange={v=>changeAcademicScope('assessmentProgramme',v)}/></label><label>Curriculum<Drop value={curriculum?.id||''} options={recordOptions(curricula)} onChange={v=>changeAcademicScope('assessmentCurriculum',v)}/></label><label>Academic Policy<div className={s.assessmentInherited}>{policy?.name||'Not configured'}</div></label><label>Grading Framework<div className={s.assessmentInherited}>{policy?.gradingSystem||'Not configured'}{policy?.grading?' — '+policy.grading:''}</div></label></div><small>Existing academic records are reused. Programme selection is optional for standalone courses.</small></section>}{academicApplicable&&<div className={s.outcomeCounts}>{[{label:'PEOs',count:peos.length},{label:'POs',count:pos.length},{label:'PSOs',count:psos.length},{label:'COs',count:outcomes.length}].map(item=><div key={item.label}><strong>{item.count}</strong><span>{item.label}</span></div>)}</div>}<div className={s.assessmentTabs} role="group" aria-label="Assessment sections">{['Assessment Rules','Academic Outcomes','Course Outcomes','CO–PO–PSO Mapping'].map((label,i)=>(academicApplicable||i===0||i===2)?<button type="button" key={label} aria-pressed={visibleAssessmentTab===i} onClick={()=>AT(i)}>{label}</button>:null)}</div><div className={s.assessmentContent}>{visibleAssessmentTab===0&&<div className={s.assessmentPane}><h3>Assessment Scheme</h3><label>Assessment method<Drop value={f.assessmentScheme||'Internal and external'} options={opts(['Internal and external','Overall only'])} onChange={v=>F({...draft,fields:{...f,assessmentScheme:v,...(v==='Overall only'?{internal:'100',external:'0',assessmentPassingMode:'Overall only'}:{})}})}/></label><div className={s.assessmentGrid}>{splitScheme&&<>{field('internal','Internal (%)','number')}{field('external','External (%)','number')}</>}<label>Passing Rule<Drop value={externalRule?'Overall and external':'Overall only'} options={opts(splitScheme?['Overall only','Overall and external']:['Overall only'])} onChange={v=>set('assessmentPassingMode',v)}/></label>{field('passing','Overall passing (%)','number')}{externalRule&&field('externalPassing','External passing (%)','number')}<label>Grade Letters<div className={s.assessmentInherited}>{policy?.grading||policy?.gradingSystem||'Not configured'}</div></label></div>{splitScheme&&<><div className={weightsValid?s.weightGood:s.weightBad} role="status">Weights total {Number(f.internal||0)+Number(f.external||0)}%{!weightsValid?' — must equal 100%':''}</div><h3>{isLab?"Internal Practical Components":"Internal Components"}</h3><div className={s.componentGrid}>{components.map(k=><label key={k}>{componentLabel(k)}<input type="number" min="0" max="100" value={f['assessment'+k]||''} onChange={e=>set('assessment'+k,e.target.value)}/></label>)}</div>{hasComponents&&<small className={Math.abs(componentTotal-Number(f.internal))<0.000001?s.success:s.error}>Components total {componentTotal}% of {f.internal}% internal weight</small>}</>}</div>}{visibleAssessmentTab===1&&<div className={s.assessmentPane}>{programme&&<section className={s.academicConfig}><h3>Inherited Academic Outcomes</h3>{[{label:'Programme Educational Objectives (PEOs)',records:peos},{label:'Programme Outcomes (POs)',records:pos},{label:'Programme Specific Outcomes (PSOs)',records:psos}].map(group=><details key={group.label} className={s.outcomeCard}><summary><strong>{group.label} · {group.records.length}</strong><span className={s.outcomeArrow}/></summary>{group.records.length?group.records.map(r=><p key={r.id} className={s.outcomeText}><strong>{r.code}</strong> — {r.name||r.description||''}</p>):<p className={s.outcomeText}>No approved records for this programme.</p>}</details>)}</section>}{!programme&&<p>Select a programme to retrieve academic outcomes.</p>}</div>}{visibleAssessmentTab===2&&<div className={s.assessmentPane}><h3>Course Outcomes</h3>{!inheritedCO.length&&programme&&<small>Enter course-specific descriptions for the initial CO rows. Programme outcomes are inherited above.</small>}{!outcomes.length&&<p>Select a programme or add a course outcome below.</p>}{outcomes.map(o=><div key={o.id} className={s.compactCoRow}><strong>{o.code}</strong>{inheritedCO.some(r=>r.id===o.id)?<p className={s.outcomeText} style={{flex:1}}>{o.name}</p>:<><input aria-label={o.code+' description'} placeholder="Course outcome description" style={{flex:1,minWidth:0}} value={o.name} onChange={e=>updateOutcome(o.id,{name:e.target.value})}/><button type="button" aria-label={'Delete '+o.code} className={s.outcomeDelete} onClick={()=>F({...draft,fields:{...f,assessmentInitialRows:'removed'},outcomes:outcomes.filter(x=>x.id!==o.id)})}><StructureIcon name="trash"/></button></>}{showBloom&&<label className={s.bloomField}>Bloom’s Taxonomy<Drop value={bloomValue(o.id)} options={bloomOptions} onChange={v=>set('bloom:'+o.id,v)}/></label>}</div>)}<div className={s.outcomeAdd}><button type="button" onClick={()=>{let n=1;while(outcomes.some(o=>o.code==='CO'+n))n++;F({...draft,outcomes:[...outcomes,{id:id(),code:'CO'+n,name:'',mapping:Object.fromEntries(targets.map(t=>[t.id,'0']))}]})}}>＋ Add Course Outcomes</button></div></div>}{visibleAssessmentTab===3&&<div className={s.assessmentPane}>{<><div className={s.mappingHeading}><h3>CO–PO & PSO Mapping</h3><div className={s.outcomeAdd}><button type="button" onClick={()=>{let n=1;while(outcomes.some(o=>o.code==='CO'+n))n++;F({...draft,outcomes:[...outcomes,{id:id(),code:'CO'+n,name:'',mapping:Object.fromEntries(targets.map(t=>[t.id,'0']))}]})}}>＋ Add Course Outcomes</button></div></div><small className={s.mappingLegend}>0 — None · 1 — Low · 2 — Medium · 3 — High</small>{!programme?<p>Select a programme to retrieve its PO and PSO records.</p>:!targets.length?<p>No PO or PSO records configured for this programme.</p>:<div className={s.mappingScroll}><table className={s.mappingTable}><thead><tr><th>Outcomes</th>{targets.map(t=><th key={t.id} title={t.name||t.description}>{t.code}</th>)}</tr></thead><tbody>{outcomes.map(o=><tr key={o.id}><th title={o.name||o.code}>{o.code}</th>{targets.map(t=><td key={t.id}><MappingLevel label={`${o.code} to ${t.code}`} value={strength(o,t.id)} onChange={v=>updateOutcome(o.id,{mapping:{...o.mapping,[t.id]:v}})}/></td>)}</tr>)}</tbody></table>{!outcomes.length&&<p className={s.mappingEmpty}>Add a course outcome to generate its mapping row.</p>}</div>}</>}</div>}</div></>}</div>;break;case 5:body=<>{extraPanel(5)}<section className={s.ownershipSection}><h2>Course Ownership</h2><div className={s.grid}>{field('owner','Course Owner','text',recordOptions(rows('users').filter(r=>r.status==='Active'&&r.role==='Coordinator')))}{field('author','Content Author','text',recordOptions(rows('users').filter(r=>r.status==='Active'&&r.role==='Coordinator')))}{field('reviewer','Reviewer','text',recordOptions(rows('users').filter(r=>r.status==='Active'&&r.role==='Coordinator')))}</div></section><section className={s.ownershipSection}><h2>Default Access & Pricing</h2><div className={s.grid}>{field('pricing','Pricing','text',opts(['Free','Subscription']))}{f.pricing==='Subscription'&&field('price','Price','number')}{field('enrolment','Default enrolment method','text',opts(['Open','Approval Required','Assigned']))}{field('visibility','Catalogue visibility','text',opts(['Visible','Hidden']))}{field('access','Default access','text',opts(['Required','Optional']))}</div></section><section className={s.ownershipSection}><h2>Course Settings</h2><div className={s.grid}>{field('completion','Completion rule','text',opts(['All required topics','Manual approval']))}<div className={s.releaseField}><span>Catalogue release date</span><ReleaseCalendar value={f.release||''} onChange={v=>set('release',v)}/></div><label className={s.policyField}>Course policy<textarea rows={3} value={f.policy||''} onChange={e=>set('policy',e.target.value)} ref={el=>{if(el){el.style.height='auto';el.style.height=el.scrollHeight+'px'}}}/></label></div></section><section className={`${s.ownershipSection} ${s.feedbackSettings}`}><h2>Learner Ratings &amp; Feedback</h2><div className={s.feedbackOption}><div><strong>Enable learner ratings</strong><small>Request a star rating and optional review after learning requirements are completed.</small></div><button type="button" role="switch" aria-label="Enable learner ratings" aria-checked={f.ratingsEnabled==='Yes'} className={s.feedbackSwitch} onClick={()=>{set('ratingsEnabled',f.ratingsEnabled==='Yes'?'No':'Yes');E('')}}><span/></button></div><div className={s.feedbackOption}><div><strong>Enable learner feedback</strong><small>Request feedback through the existing Survey &amp; Polling module.</small></div><button type="button" role="switch" aria-label="Enable learner feedback" aria-checked={f.feedbackEnabled==='Yes'} className={s.feedbackSwitch} onClick={()=>toggleFeedback(f.feedbackEnabled!=='Yes')}><span/></button></div>{f.feedbackEnabled==='Yes'&&<div className={s.feedbackSurvey}><label>Feedback survey <span className={s.feedbackRequired}>*</span><Drop value={feedbackSurveyValue} options={feedbackSurveyOptions} onChange={changeFeedbackSurvey}/></label>{!feedbackSurveys.length&&<small>No published, versioned surveys available. Publish a survey in Survey &amp; Polling first.</small>}{feedbackSurveyValue&&!selectedFeedbackSurvey&&<small className={s.error}>The saved survey version is unavailable. Select another published version.</small>}</div>}<p className={s.feedbackHint}>{f.ratingsEnabled==='Yes'||f.feedbackEnabled==='Yes'?'Enabled submissions are required before final course completion.':'No additional rating or feedback requirement.'}</p></section></>;break;default:{
 const userName=(key:string)=>rows('users').find(r=>r.id===f[key])?.name||'Not selected';
 const details=(items:[string,string|undefined][]) => <dl className={s.reviewDetails}>{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd></div>)}</dl>;
 const metadata:[string,string][]=[['Course name','name'],['Course code','code'],[step2AcademicMetadata?'SIS / ERP ID':'Course ID (optional)','erp'],['Category','category'],['Course type','courseType'],['Course nature','nature'],['Academic level','academicLevel'],['Lecture hours','lecture'],['Tutorial hours','tutorial'],['Practical hours','practical'],['Duration','duration'],['Duration unit','durationUnit'],['Across semesters','acrossSemesters'],['Level','level'],['Language','language'],['Delivery mode','deliveryMode'],['Prerequisites','prerequisites'],['Tags','tags'],['Course summary','summary']];
 const sections:ReactNode[]=[details([['Selected template',courseTemplates.find(t=>t.value===f.template)?.label||f.template]]),<>{details([...metadata.filter(([,key])=>step2AcademicMetadata||!step2AcademicKeys.includes(key)).map(([label,key]):[string,string]=>[label,f[key]]),...(step2CreditBearing?[['Credit framework',rows('credits').find(r=>r.id===f.creditFramework)?.name||f.creditFramework],['Credits',f.credits]] as [string,string][]:[]),['Version',f.version||'1.0'],...(pinnedSyllabus?[['Official syllabus version',pinnedSyllabus.syllabus.version],['Official syllabus reference',pinnedSyllabus.syllabus.reference],['Curriculum version',pinnedSyllabus.curriculum.version]] as [string,string][]:[]),...(step2AcademicTemplate?[['Programme',programme?.name||''],['Curriculum',curriculum?.name||'']] as [string,string][]:[]),...(step2LearningReferences?[['Course objectives',f.syllabusObjectives],[step2AcademicMetadata?'Prescribed textbooks':'Learning resources',f.syllabusTextbooks],['Recommended readings',f.syllabusReferences]] as [string,string][]:[])])}</>,<>{details([['Banner',f.bannerName],['Thumbnail',f.thumbnailName],['Card colour',f.color],['Card badge',f.badge||'None']])}<div className={s.reviewImages}>{f.thumbnail&&<img src={f.thumbnail} alt="Course thumbnail"/>}{f.banner&&<img src={f.banner} alt="Course banner"/>}</div></>,<>{syllabusCoverageView}{details([['Structure',names.join(' → ')],...(isLab?[['Experiments',String(draft.chapters.length)],['Procedures',String(lessons.length)]] as [string,string][]:[]),[isLab?'Tasks':'Topics',String(allTopics.length)],[isLab?'Experiment-wise teaching hours':first+'-wise teaching hours',Object.keys(f).some(k=>k.startsWith('syllabusUnitHours:'))?unitHours(draft):f.syllabusHours]])}{detailed&&modules.map(m=><Fragment key={m.id}><p><strong>{m.title}</strong> — {draft.chapters.filter(c=>m.chapterIds.includes(c.id)).map(c=>c.title).join(', ')}</p>{moduleOutcomeReview(m.id)}</Fragment>)}{draft.chapters.map(c=><div className={s.reviewStructure} key={c.id}><strong>{c.title}</strong>{depth>1&&moduleOutcomeReview(c.id)}{f['syllabusUnitHours:'+c.id]&&<p>Teaching hours: {f['syllabusUnitHours:'+c.id]}</p>}{f['syllabusUnitObjectives:'+c.id]&&<p>Learning objectives: {f['syllabusUnitObjectives:'+c.id]}</p>}{c.lessons.map(l=><div key={l.id}>{hasLessons&&<strong>{l.title}</strong>}{hasLessons&&moduleOutcomeReview(l.id)}<ul>{l.topics.map(t=><li key={t.id}>{t.title} — {t.type}{t.duration?` · ${t.duration}`:''}<small className={s.completionReviewText}>{completionRuleText(t)}</small></li>)}</ul></div>)}</div>)}</>,<>{useGenericEvaluation&&<>{details([...(academicApplicable?[['Programme',programme?.name],['Curriculum',curriculum?.name],['Academic policy',policy?.name]] as [string,string|undefined][]:[]),['Assessment scheme',f.assessmentScheme],['Internal weight',f.internal],['External weight',f.external],['Passing percentage',f.passing],['Passing mode',f.assessmentPassingMode],...(externalRule?[['External passing percentage',f.externalPassing]] as [string,string][]:[]),...components.map((k):[string,string]=>[componentLabel(k),f['assessment'+k]])])}{academicApplicable&&[['PEOs',peos],['POs',pos],['PSOs',psos]] .map(([label,records])=><div key={String(label)}><h3>{String(label)}</h3>{(records as RecordRow[]).map(r=><p key={r.id}><strong>{r.code}</strong> — {r.name||r.description}</p>)}</div>)}<h3>Course Outcomes</h3>{outcomes.map(o=><p key={o.id}><strong>{o.code}</strong> — {o.name||'Not entered'}{showBloom&&<> — Bloom’s Taxonomy: {bloomLabel(o.id)}</>}</p>)}{academicApplicable&&<><h3>CO–PO–PSO Mapping</h3>{targets.length>0&&outcomes.length>0?<div className={s.mappingScroll}><table className={s.mappingTable}><thead><tr><th>CO</th>{targets.map(t=><th key={t.id}>{t.code}</th>)}</tr></thead><tbody>{outcomes.map(o=><tr key={o.id}><th>{o.code}</th>{targets.map(t=><td key={t.id}>{strength(o,t.id)}</td>)}</tr>)}</tbody></table></div>:<p>No mapping available.</p>}<small>0 — None · 1 — Low · 2 — Medium · 3 — High</small></>}</>}</>,details([['Course owner',userName('owner')],['Content author',userName('author')],['Reviewer',userName('reviewer')],['Pricing',f.pricing],...(f.pricing==='Subscription'?[['Price',f.price]] as [string,string][]:[]),['Default enrolment',f.enrolment],['Catalogue visibility',f.visibility],['Default access',f.access],['Completion rule',f.completion],['Catalogue release date',f.release],['Course policy',f.policy],['Learner ratings',f.ratingsEnabled==='Yes'?'Enabled':'Disabled'],['Learner feedback',f.feedbackEnabled==='Yes'?'Enabled':'Disabled'],...(f.feedbackEnabled==='Yes'?[['Feedback survey',selectedFeedbackSurvey?.name||selectedFeedbackSurvey?.title||f.feedbackSurveyId],['Feedback survey version',f.feedbackSurveyVersion]] as [string,string][]:[])])];
 body=<><p className={s.reviewIntro}>Review your course configuration before submitting for review.</p><section className={s.reviewHero}><div><h2>{f.name||'Untitled Course'}</h2><p>{f.code||'—'}{programme?.name?` | ${programme.name}`:''} | Version 1.0</p></div><span className={s.reviewDraft}>Draft</span></section>{flowSteps.slice(0,-1).map((v,i)=>{const warning=validate(i);return <section className={s.reviewCard} key={v}><div className={s.reviewHeader}><span className={s.reviewIcon}><StructureIcon name="check"/></span><div className={s.reviewHeading}><h3>{i+1}. {v}</h3><small className={warning?s.error:s.success}>{warning||'Ready'}</small></div><button type="button" onClick={()=>void savePage(i)}>Edit</button></div><details><summary>View details</summary><div className={s.reviewContent}>{sections[i]}{i===4&&revisedObjectiveEnabled&&draft.outcomes.map(o=><div key={o.id}><strong>{o.code} — {o.name}</strong><p>{allTopics.filter(t=>o.mapping[t.id]==='1').map(t=>t.title).join(', ')||'No mapped content'}</p></div>)}{extended&&details(templateFieldsFor(i).map(([k,label]):[string,string]=>[label.replace(/ \*$/,''),f[k]]))}{extended&&i===3&&draft.chapters.map(c=><div key={c.id}><h3>{c.title}</h3>{details(nodeFields(0,c.id).map(([k,l]):[string,string]=>[l,f[k]]))}{c.lessons.map(l=><div key={l.id}><strong>{l.title}</strong>{details(nodeFields(1,l.id).map(([k,n]):[string,string]=>[n,f[k]]))}{l.topics.map(t=><div key={t.id}><strong>{t.title}</strong>{details(nodeFields(2,t.id).map(([k,n]):[string,string]=>[n,f[k]]))}</div>)}</div>)}</div>)}{isLab&&labFields[i]&&details(labFields[i].map(([k,label]):[string,string]=>[label.replace(/ \*$/,''),f[k]]))}{isLab&&i===3&&draft.chapters.map(c=><div key={c.id}><h3>{c.title}</h3>{details([['Aim',f['labAim:'+c.id]],['Procedure',f['labMethod:'+c.id]],['Expected result',f['labExpected:'+c.id]],['Resources',f['labMaterials:'+c.id]]])}</div>)}</div></details></section>})}<p className={s.reviewIntro}>{isLab?"Submit the laboratory course master for review. Approval and publishing remain in Course Reviews & Approvals. Actual laboratory schedules, faculty and learner allocation belong to Course Offerings.":"Submit the course master for review. Approval and publishing remain in Course Reviews & Approvals. Faculty and learner allocation belong to Course Offerings."}</p></>;break;
 } }
 return <div className={s.shell}><Sidebar collapsed={collapsed} moduleView courseView active="createCourse" onToggle={()=>C(!collapsed)} onNavigate={nav} onLogout={logout}/><div className={s.workspace}><Header institution={session.institution||''} onToggle={()=>C(!collapsed)} onLogout={logout}/><main className={s.main}><div className={s.crumb}><Link href="/dashboard">Dashboard</Link> » <Link href="/course-management/all-courses">Course Management</Link> » Create Course » <strong>{flowSteps[draft.step]}</strong></div><div className={`${s.row} ${s.pageHeading}`}><div><h1>Create Course</h1><p>Step <b>{draft.step+1}</b> Of {steps.length} | {flowSteps[draft.step]}{draft.step===3&&(" | Course | "+names.map(plural).join(" | "))}</p></div></div>{notice&&<p role="status" className={s.success}>{notice}</p>}<div className={s.layout}>{draft.step===3?<div className={s.structureSide}><nav className={`${s.panel} ${s.stepNav}`} aria-label="Course creation steps">{flowSteps.map((v,i)=><button key={v} disabled={i>draft.step} aria-current={i===draft.step?"step":undefined} className={i===draft.step?s.active:i<draft.step?s.completed:''} onClick={()=>{if(i!==draft.step)void savePage(i)}}><span>{i+1}</span>{v}</button>)}</nav><div className={s.structureReference} id="course-structure-reference"><CourseStructureTree key={draft.id+":"+names.join("|")} draft={draft} names={names} selected={chosenStructure?structureSelection:ROOT} onSelect={SS} onChange={applyStructure} onError={E} onUndo={undoStructure} onRedo={redoStructure} canUndo={canUndoStructure} canRedo={canRedoStructure} disabled={structureDisabled} sources={sourceCourses} loadSource={readStructureSource}/>{structureFeedback&&<p className={s.structureFeedback} role="status">{structureFeedback}</p>}{error&&<p className={s.error} aria-live="polite">{error}</p>}</div></div>:<nav className={`${s.panel} ${s.stepNav}`} aria-label="Course creation steps">{flowSteps.map((v,i)=><button key={v} disabled={i>draft.step} aria-current={i===draft.step?"step":undefined} className={i===draft.step?s.active:i<draft.step?s.completed:''} onClick={()=>{if(i!==draft.step)void savePage(i)}}><span>{i+1}</span>{v}</button>)}</nav>}<section className={`${s.panel} ${s.stepBody}`} data-step={draft.step}>{draft.step!==3&&<h2>{draft.step===0?"Choose a Course Template":draft.step===2?"Course visuals":draft.step===4?(isLab?"Practical Evaluation & Outcomes":extended?.steps[4]||"Assessment Scheme & Outcomes"):flowSteps[draft.step]}</h2>}{draft.step===1&&<p>{step2AcademicMetadata?'Set Once, Reused Across Every Offering And Term.':'Set once, reused across course offerings.'}</p>}{draft.step===2&&<p>Your Banner And Thumbnail. The First Thing Learners See.</p>}{draft.step===4&&<p>Evaluate Learner Performance And Progress</p>}{body}{isLab&&draft.step===1&&<section className={s.syllabusSection}><h2>Laboratory configuration</h2>{metadataGrid('lab',s.syllabusGrid,labFields[1].map(([k,label,type,options])=><div key={k} className={s.syllabusWide}>{type==='textarea'?<label>{label}<LabAutoTextarea value={f[k]||''} onChange={v=>set(k,v)}/></label>:field(k,label,type,options?opts(options):undefined)}</div>))}</section>}{isLab&&draft.step===5&&labPanel(5,"Laboratory delivery defaults (configured for actual delivery in Course Offerings)")}{draft.step===1&&step2LearningReferences&&<section className={s.syllabusSection}><h2>{step2AcademicMetadata?'University Syllabus':'Learning Objectives & References'}</h2>{metadataGrid('syllabus',s.syllabusGrid,<><div key="syllabusObjectives" className={s.syllabusWide}>{field('syllabusObjectives','Course Objectives','textarea')}</div>{field('syllabusTextbooks',step2AcademicMetadata?'Prescribed Textbooks (optional)':'Learning Resources (optional)','textarea')}{field('syllabusReferences','Recommended Readings (optional)','textarea')}</>)}</section>}{error&&<p role="alert" className={s.error}>{error}</p>}<footer className={s.footer}><button disabled={!draft.step} onClick={back}>← Back</button><button type="button" disabled={imageBusy||uploading||restoring} onClick={()=>void savePage()}>Save as Draft</button><Link href="/course-management/all-courses" onClick={e=>{if(!confirm('Leave course creation? Unsaved changes will be lost.'))e.preventDefault()}}>Cancel</Link><button className={s.primary} disabled={imageBusy||uploading||restoring} onClick={draft.step===steps.length-1?publish:next}>{draft.step===steps.length-1?'Submit for Review':'Next →'}</button></footer></section></div></main></div>{preview&&<div className={s.overlay}><section className={s.dialog+((['PowerPoint','Excel Spreadsheet','Audio / Podcast'].includes(preview.type)||urlTypes.includes(preview.type))?' '+s.formatReviewDialog:'')+(urlTypes.includes(preview.type)?' '+s.linkedReviewDialog:'')+(['PowerPoint','Excel Spreadsheet'].includes(preview.type)?' '+s.officeReviewDialog:'')+(preview.type==='Digital Textbook'?' '+s.textbookDialog:'')+(preview.type==='LTI 1.3 Advantage'?' '+s.ltiDialog:'')+(preview.type==='Interactive HTML5'?' '+s.html5Dialog:'')+(preview.type==='Simulation'?' '+s.simulationDialog:'')+(preview.type==='Interactive Video'?' '+s.ivDialog:'')+(immersiveType(preview.type)?' '+s.immersiveDialog:'')} role="dialog" aria-modal="true" aria-label={'Review '+(preview.title||preview.type)}><div className={s.row}><h2>{preview.title||(urlTypes.includes(preview.type)?'Content Preview':preview.type)}</h2><button onClick={()=>PV(null)}>Close</button></div>{preview.description&&<p>{preview.description}</p>}{preview.type==='H5P'?<H5PPackageReview topic={preview} file={files.current[preview.id]}/>:immersiveType(preview.type)?(files.current[preview.id]?(immersiveZipType(preview.type)?<ImmersivePackageReview key={preview.id} file={files.current[preview.id]} title={preview.title} type={preview.type}/>:<ImmersiveModelReview key={preview.id} file={files.current[preview.id]} title={preview.title} type={preview.type}/>):<p role="alert">Saved immersive content is unavailable. Replace the file in the content form.</p>):preview.type==='Simulation'?(files.current[preview.id]?<SimulationReview key={preview.id} file={files.current[preview.id]} title={preview.title}/>:<p role="alert">Saved Simulation ZIP is unavailable. Replace the file in the content form.</p>):isLearningPackage(preview.type)?<ScormReview key={preview.id} topic={preview} file={files.current[preview.id]}/>:preview.type==='Interactive Video'?(files.current[preview.id]?<InteractiveVideoReview key={preview.id} file={files.current[preview.id]} config={preview.config} initialMode={videoReviewMode} onChange={items=>{if(!editableStructure())return false;const config=videoInteractionsConfig(preview.config,items);patchTopic(preview.id,{config});PV(old=>old&&old.id===preview.id?{...old,config}:old);return true}}/>:<p role="alert">Saved video is unavailable. Replace the file in the content form.</p>):preview.type==='Interactive HTML5'?(files.current[preview.id]?<Html5Review key={preview.id} file={files.current[preview.id]} title={preview.title}/>:<p role="alert">Saved HTML5 ZIP is unavailable. Replace the file in the content form.</p>):preview.type==='LTI 1.3 Advantage'?<LtiProviderReview topic={preview}/>:preview.type==='Digital Textbook'?<TextbookReview key={preview.id} source={preview.source} file={files.current[preview.id]} title={preview.title}/>:preview.type==='External Website'?<WebsiteReview key={preview.id} source={preview.source} title={preview.title}/>:urlTypes.includes(preview.type)?<LinkedContentReview source={preview.source} title={preview.title} type={preview.type}/>:readDocument(preview.document)?.pdfKey?<DocumentPreview document={readDocument(preview.document)!}/>:fileTypes[preview.type]?(files.current[preview.id]?<UploadedPreview file={files.current[preview.id]} onSave={file=>{void (async()=>{try{const fileKey=`${tenant}:${draft.id}:${preview.id}:${id()}`;await storePdf(fileKey,file);files.current[preview.id]=file;patchTopic(preview.id,{file:file.name,fileKey});PV({...preview,file:file.name,fileKey})}catch{E('Unable to save edited file.')}})()}}/>:<p>File unavailable in this browser. Select it again.</p>):editorTypes.includes(preview.type)?(readDocument(preview.document)?<DocumentPreview document={readDocument(preview.document)!}/>:<p>Confirm the document first.</p>):<pre>{preview.source||preview.config||'No preview available'}</pre>}</section></div>}</div>
}
