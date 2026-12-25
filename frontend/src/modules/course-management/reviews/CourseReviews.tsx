'use client';
import {syllabusText} from '../manage-course/courseLifecycle';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import {readSession,isAdmin} from '../config/access';
import {load,save,permitted,type Data,type RecordRow} from '../../foundation/store';
import shell from '../../foundation/Foundation.module.css';
import s from './CourseReviews.module.css';
import {readDocument,readPdf,hydrateLearningDocuments,readCourseDraft} from '../create-course/learningDocument';
import {registry} from '../../administration/registry';
import {moduleOutcomeKey,fileTypes,textTypes,urlTypes,editorTypes} from '../create-course/content';
import {isLearningPackage,scormInfo} from '../create-course/scormPackage';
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

const templateLabels:Record<string,string>={"Academic & Curriculum": "Academic / Semester Course", "Video Course": "Self-Paced Course", "Live Masterclass": "Instructor-Led Course", "Blended Learning": "Blended Learning Course", "Microlearning": "Microlearning Course", "Competency-Based / Skill Training": "Competency-Based / Skill Training", "Practical & Laboratory": "Practical / Laboratory Training", "Compliance & Mandatory": "Compliance & Mandatory Training", "Certification Course": "Certification Course", "Bootcamp & Intensive": "Workshop / Bootcamp", "Awareness & Outreach": "Awareness & Community Training", "Internship & Apprenticeship": "Internship / Apprenticeship", "Custom Template": "Blank / Custom Course", "Academic Course": "Academic / Semester Course", "Blank Course": "Blank / Custom Course"};
const templateLabel=(value:string|undefined)=>value?(templateLabels[value]||value):'Not configured';
const defaultSections=['Template','Course Metadata','Image & Card','Structure','Assessment & Outcomes','Settings & Ownership','Review & Publish'];

const labFields:Record<number,[string,string,string?,string[]?][]>= {1:[['labMode','Laboratory mode *','text',['','Physical','Virtual','Coding / E-Lab','Hybrid']],['labObjectives','Laboratory objectives *','textarea'],['labResources','Equipment / software / resources *','textarea'],['labSafety','Safety and usage instructions *','textarea'],['labExpectedHours','Estimated laboratory hours','number']],4:[['labEvaluation','Practical evaluation method *','text',['','Demonstration','Practical examination','Observation and viva','Rubric-based evaluation']],['labEvidence','Evidence requirement *','text',['','Lab record','Code submission','Observation report','Demonstration','Multiple evidence types']],['labRubric','Evaluation criteria *','textarea'],['labViva','Viva required','text',['','Yes','No']],['labAttempts','Maximum practical attempts','number']],5:[['labSupervision','Supervision *','text',['','Faculty supervised','Independent practice','Mixed']],['labAccess','Laboratory access *','text',['','Scheduled access','Open practice','Approval required']],['labCompletion','Practical completion requirement *','text',['','All required tasks','All tasks and practical pass','Faculty verification']],['labSupervisor','Laboratory supervisor requirements','textarea']]};

const templateOf=(c:RecordRow)=>c.template||c.format||'Blank Course';
const academic=(c:RecordRow)=>templateOf(c)==='Academic & Curriculum'||(['Blank Course','Custom Template'].includes(templateOf(c))&&c.nature==='Credit Bearing');
const generic=(c:RecordRow)=>c.templateRevision==='3'?academic(c):academic(c)||['Blank Course','Practical & Laboratory'].includes(templateOf(c))||!extendedTemplates[templateOf(c)];
const sectionsFor=(c:RecordRow)=>templateOf(c)==='Practical & Laboratory'?['Template','Laboratory Details','Image & Card','Experiments & Practical Tasks','Practical Evaluation & Outcomes','Laboratory Settings & Ownership','Review & Publish']:(c.templateRevision==='3'?revisedTemplates[templateOf(c)]?.steps:undefined)||extendedTemplates[templateOf(c)]?.steps||defaultSections;
function extra(c:RecordRow,step:number,showAcademic=true):[string,string|undefined][]{const t=templateOf(c);if(t==='Academic & Curriculum'&&!showAcademic)return [];if(c.templateRevision==='3'&&revisedTemplates[t]){const items=[...(revisedTemplates[t].fields[step]||[]),...(t==='Academic & Curriculum'?(extendedTemplates[t]?.fields[step]||[]):[])];const rules:Record<string,[string,string]>={"v3_2_5_1": ["v3_2_5_0", "Yes"], "v3_3_5_2": ["v3_3_5_1", "Yes"], "v3_8_5_4": ["v3_8_5_3", "Yes"], "v3_9_5_1": ["v3_9_5_0", "Yes"], "v3_12_5_1": ["v3_12_5_0", "Yes"], "v3_7_1_10": ["v3_7_1_9", "Yes"], "v3_7_1_11": ["v3_7_1_10", "Custom"], "v3_7_5_1": ["v3_7_5_0", "Yes"], "v3_8_1_9": ["v3_8_1_8", "Fixed duration"], "v3_11_5_1": ["v3_11_5_0", "Yes"]};return items.filter(([key])=>{const rule=rules[key];return !rule||c[rule[0]]===rule[1]}).map(([k,label])=>[label.replace(/\s*\*$/,''),c[k]]);}const fields=t==='Practical & Laboratory'?labFields[step]||[]:extendedTemplates[t]?.fields[step]||[];return fields.filter(([k])=>!(step===1&&((t==='Project & Research'&&['projectMin','projectMax'].includes(k)&&(!c.projectMode||c.projectMode==='Individual'))||(t==='Skill & Certification'&&k==='skillReference'&&c.skillCertificate!=='External certification preparation')))).map(([k,label])=>[label.replace(/ \*$/,''),c[k]]);}

const parse=<T,>(v:string|undefined,fallback:T):T=>{try{return JSON.parse(v||'') as T}catch{return fallback}};
const empty=()=>defaultSections.map(()=>({status:'',comment:''}));
const pending=['Pending Review','Under Review'];
const final=['Awaiting Approval'];
const adminRoles=['Institute Admin','Academy Admin','Organization Admin','Bootcamp Admin','Department Admin'];
type Check={status:string;comment:string};
type TreeTopic={id:string;title?:string;type?:string;required?:string;category?:string;duration?:string;description?:string;document?:string;fileKey?:string;file?:string;source?:string;config?:string};
type TreeLesson={id:string;title?:string;topics?:TreeTopic[]};
type TreeChapter={id:string;title?:string;lessons?:TreeLesson[]};
function parseArray<T>(value?:string):T[]{try{const x=JSON.parse(value||'[]');return Array.isArray(x)?x:[]}catch{return []}}
// Keep academic data and digital-course metadata separate. Read only this
// institution's records and the immutable snapshot saved by CreateCourse.
type PinnedUnit={id:string;name:string;hours:string;outcomes:string;resources:string;topics:{id:string;name:string}[]};
type PinnedSyllabus={
 syllabus:RecordRow;mapping:RecordRow;programme:RecordRow;
 curriculum:RecordRow;course:RecordRow;units:PinnedUnit[];
};
const pinIdentityKeys=[
 'syllabusId','syllabusVersion','syllabusProgrammeId','syllabusCurriculumId',
 'syllabusCourseId','syllabusMappingId'
] as const;
function readPinnedSyllabus(fields?:Record<string,string>):PinnedSyllabus|undefined{
 if(!fields?.syllabusId||!fields.syllabusSnapshot)return;
 const p=parse<PinnedSyllabus|null>(fields.syllabusSnapshot,null);
 if(
  p?.syllabus?.id===fields.syllabusId&&p.syllabus.version===fields.syllabusVersion&&
  p.programme?.id===fields.syllabusProgrammeId&&p.curriculum?.id===fields.syllabusCurriculumId&&
  p.course?.id===fields.syllabusCourseId&&p.mapping?.id===fields.syllabusMappingId&&
  p.mapping.curriculum===p.curriculum.id&&p.mapping.course===p.course.id&&
  p.curriculum.programme===p.programme.id&&Array.isArray(p.units)&&p.units.length>0&&
  new Set(p.units.map(u=>u?.id)).size===p.units.length&&
  p.units.every(u=>!!u&&typeof u.id==='string'&&typeof u.name==='string'&&
   Array.isArray(u.topics)&&u.topics.length>0&&
   u.topics.every(t=>!!t&&typeof t.id==='string'&&typeof t.name==='string'))&&
  new Set(p.units.flatMap(u=>u.topics.map(t=>t.id))).size===p.units.reduce((n,u)=>n+u.topics.length,0)
 )return p;
}
function tenantTypeFor(institutionId:string,fallback:string){
 try{
  const r=registry(),institution=r.institutions.find(i=>i.id===institutionId);
  return r.tenants.find(t=>t.id===institution?.tenantId)?.type||fallback;
 }catch{return fallback;}
}
function nonAcademicTenant(type:string){
 const key=(type||'').trim().toLowerCase().replace(/[\s_-]+/g,' ');
 return ['corporate','corporation','government','government agency','govt','ngo',
 'non governmental organization','non governmental organisation','bootcamp',
 'training bootcamp','corporate organization','corporate organisation'].includes(key);
}
function topicSource(fields:Record<string,string>,nodeId:string,pin:PinnedSyllabus){
 const prefix='syllabusSource:'+nodeId+':';
 if(fields[prefix+'syllabusId']!==pin.syllabus.id||
    fields[prefix+'version']!==pin.syllabus.version||
    fields[prefix+'recordType']!=='topic')return undefined;
 const id=fields[prefix+'recordId'];
 for(const unit of pin.units){
  const topic=unit.topics.find(t=>t.id===id);
  if(topic)return {unit,topic};
 }
}
type CoverageUnit={id:string;name:string;total:number;mapped:number;covered:number|null;status:string;missing:string[];unmapped:string[]};
type CoverageSummary={percent:number|null;units:CoverageUnit[];supplementary:number;verified:boolean};
function syllabusCoverage(fields:Record<string,string>,pin:PinnedSyllabus,topics:TreeTopic[]):CoverageSummary{
 const mapped=new Set<string>();let supplementary=0;
 for(const t of topics){
  const ref=topicSource(fields,t.id,pin);
  if(ref)mapped.add(ref.topic.id);else supplementary++;
 }
 const units:CoverageUnit[]=pin.units.map(u=>({
  id:u.id,name:u.name,total:u.topics.length,
  mapped:u.topics.filter(t=>mapped.has(t.id)).length,
  covered:null,status:'Not evaluated',missing:[],
  unmapped:u.topics.filter(t=>!mapped.has(t.id)).map(t=>t.name)
 }));
 type SavedCoverage={percent:number;supplementary:number;units:{id:string;total:number;mapped:number;covered:number;missing:string[]}[]};
 const saved=parse<SavedCoverage|null>(fields.syllabusCoverageDetail,null);
 // The creator verifies content readiness (including stored files and content
 // configuration). Do not infer completed coverage merely from a mapped node.
 if(!saved||!Array.isArray(saved.units)||saved.units.length!==units.length||
    saved.supplementary!==supplementary||typeof saved.percent!=='number'){
  return {percent:null,units,supplementary,verified:false};
 }
 for(const unit of units){
  const entry=saved.units.find(r=>r?.id===unit.id);
  const names=pin.units.find(u=>u.id===unit.id)!.topics.map(t=>t.name);
  if(!entry||entry.total!==unit.total||entry.mapped!==unit.mapped||
     !Number.isInteger(entry.covered)||entry.covered<0||entry.covered>unit.mapped||
     !Array.isArray(entry.missing)||entry.missing.length!==unit.total-entry.covered||
     entry.missing.some(n=>typeof n!=='string'||!names.includes(n))){
   return {percent:null,units:units.map(u=>({...u,covered:null,status:'Not evaluated',missing:[]})),supplementary,verified:false};
  }
  unit.covered=entry.covered;
  unit.status=entry.covered===unit.total?'Mapped':entry.covered?'Partial':'Missing';
  unit.missing=entry.missing;
 }
 const percent=Math.round(units.reduce((sum,u)=>sum+(u.covered||0)/u.total,0)/units.length*100);
 if(saved.percent!==percent||(fields.syllabusCoverage!==undefined&&fields.syllabusCoverage!==''&&Number(fields.syllabusCoverage)!==percent)){
  return {percent:null,units:units.map(u=>({...u,covered:null,status:'Not evaluated',missing:[]})),supplementary,verified:false};
 }
 return {percent,units,supplementary,verified:true};
}
function numericVersionCompare(a:string,b:string):number|null{
 const parseVersion=(v:string)=>/^v?\d+(?:\.\d+)*$/i.test(v.trim())?v.trim().replace(/^v/i,'').split('.').map(Number):null;
 const x=parseVersion(a||''),y=parseVersion(b||'');
 if(!x||!y)return null;
 for(let i=0;i<Math.max(x.length,y.length);i++){
  const difference=(x[i]||0)-(y[i]||0);
  if(difference)return difference>0?1:-1;
 }
 return 0;
}
const usableAcademicRecord=(r:RecordRow)=>!['Deleted','Inactive','Withdrawn','Revoked'].includes(r.status);
const syllabusValueText=(value:unknown)=>typeof value==='string'?value.trim():'';
const isDigitalCourseRecord=(r:RecordRow)=>!!(r.draftPayload||r.structure||r.courseFamily||r.template||r.format);
function prescribedUnits(data:Data,syllabus:RecordRow):PinnedUnit[]{
 const active=(r:RecordRow)=>usableAcademicRecord(r)&&(r.status!=='Archived'||['Archived','Superseded','Retained'].includes(syllabus.status));
 let raw:unknown=[];
 try{raw=JSON.parse(syllabus.units||'[]')}catch{}
 const unitRows=(data.syllabusUnits||[]).filter(r=>(r.syllabus||r.syllabusId||r.syllabusVersionId)===syllabus.id&&active(r));
 const entries=unitRows.length?unitRows:Array.isArray(raw)?raw:[];
 const seen=new Set<string>();
 return entries.flatMap((entry:unknown,index:number)=>{
  if(!entry||typeof entry!=='object')return [];
  const unit=entry as Record<string,unknown>;
  const name=syllabusValueText(unit.name)||syllabusValueText(unit.title);
  const unitId=syllabusValueText(unit.id)||syllabus.id+':unit:'+index;
  if(!name||seen.has(unitId))return [];
  seen.add(unitId);
  const separate=(data.syllabusTopics||[]).filter(t=>(t.unit||t.unitId)===unitId&&(!(t.syllabus||t.syllabusId||t.syllabusVersionId)||(t.syllabus||t.syllabusId||t.syllabusVersionId)===syllabus.id)&&active(t));
  const items:unknown[]=separate.length?separate:Array.isArray(unit.topics)?unit.topics:syllabusValueText(unit.topics).split(/\r?\n/);
  const topicIds=new Set<string>();
  const topics=items.flatMap((item,i)=>{
   const obj=item&&typeof item==='object'?item as Record<string,unknown>:undefined;
   const title=typeof item==='string'?item.trim():syllabusValueText(obj?.name)||syllabusValueText(obj?.title)||syllabusValueText(obj?.topic);
   const topicId=syllabusValueText(obj?.id)||unitId+':topic:'+i;
   if(!title||topicIds.has(topicId))return [];
   topicIds.add(topicId);return [{id:topicId,name:title}];
  });
  return [{id:unitId,name,hours:syllabusValueText(unit.hours)||syllabusValueText(unit.teachingHours),outcomes:syllabusValueText(unit.outcomes)||syllabusValueText(unit.objectives),resources:syllabusValueText(unit.resources),topics}];
 });
}

type VideoInteractionKind='mcq'|'trueFalse'|'hotspot'|'information';
type VideoInteraction={id:string;at:number;kind:VideoInteractionKind;prompt:string;options:string[];correct:number;feedback:string;x:number;y:number};
const videoInteractionKinds:{value:VideoInteractionKind;label:string}[]=[{value:'mcq',label:'Multiple Choice'},{value:'trueFalse',label:'True / False'},{value:'hotspot',label:'Clickable Hotspot'},{value:'information',label:'Information Overlay'}];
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

function academicFor(c:RecordRow,tenantType:string){
 if(nonAcademicTenant(tenantType))return false;
 const template=templateOf(c);
 return academic(c)||template==='Academic Course'||
   (['Blank Course','Custom Template'].includes(template)&&!!c.syllabusId);
}
function requiresSyllabus(c:RecordRow,data:Data,tenantType:string){
 if(!academicFor(c,tenantType))return false;
 if(c.syllabusId||c.syllabusSnapshot||c.syllabusVersion)return true;
 if(templateOf(c)!=='Academic & Curriculum')return false;
 const code=(c.code||'').trim().replace(/\s+/g,' ').toLowerCase();
 return (data.courses||[]).some(r=>!isDigitalCourseRecord(r)&&usableAcademicRecord(r)&&
   (!!c.assessmentAcademicCourse&&r.id===c.assessmentAcademicCourse||
    !!code&&(r.code||'').trim().replace(/\s+/g,' ').toLowerCase()===code));
}
function courseTopics(c:RecordRow):TreeTopic[]{
 return parseArray<TreeChapter>(c.structure).flatMap(chapter=>Array.isArray(chapter?.lessons)?chapter.lessons.flatMap(lesson=>Array.isArray(lesson?.topics)?lesson.topics.filter(t=>t&&typeof t.id==='string'):[]):[]);
}
function officialProblem(data:Data,pin:PinnedSyllabus){
 const source=[...(data.syllabi||[]),...(data.syllabusVersions||[])].find(r=>r.id===pin.syllabus.id);
 if(!source||source.version!==pin.syllabus.version||
   !['Published','Adopted','Retained','Superseded','Archived'].includes(source.status))
  return 'The pinned official syllabus is not available as an issued version in this institution. Ask Academic Management to verify or adopt it.';
 const mapping=(data.curriculumCourses||[]).find(r=>r.id===pin.mapping.id);
 const curriculum=(data.curricula||[]).find(r=>r.id===pin.curriculum.id);
 const programme=(data.programmes||[]).find(r=>r.id===pin.programme.id);
 const subject=(data.courses||[]).find(r=>r.id===pin.course.id);
 if((source.mapping||source.curriculumCourse||source.mappingId)!==pin.mapping.id||
    !mapping||!usableAcademicRecord(mapping)||mapping.curriculum!==pin.curriculum.id||mapping.course!==pin.course.id||
    !curriculum||!['Approved','Published','Adopted','Active','Retained','Superseded','Archived'].includes(curriculum.status)||
    curriculum.programme!==pin.programme.id||curriculum.version!==pin.curriculum.version||
    !programme||!usableAcademicRecord(programme)||!subject||!usableAcademicRecord(subject)||isDigitalCourseRecord(subject))
  return 'The pinned programme, curriculum version or subject mapping is no longer consistent with Academic Management.';
 if(['owner','authority','reference','awarding','effective','source','sourceType','assessment'].some(k=>(source[k]||'')!==(pin.syllabus[k]||''))||
    JSON.stringify(prescribedUnits(data,source))!==JSON.stringify(pin.units))
  return 'The official syllabus differs from the saved snapshot. Request revision and select the applicable issued version again.';
 return '';
}
const completeCoverage=(coverage:CoverageSummary)=>coverage.verified&&coverage.units.length>0&&coverage.units.every(u=>u.covered===u.total);
const validLearningUrl=(value:string)=>{try{const url=new URL(value.trim());return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password}catch{return false}};
async function configuredTopic(t:TreeTopic){
 const type=t.type||'',config=t.config||'';
 try{
  if(!type||!t.title?.trim())return false;
  if(isLearningPackage(type)&&!scormInfo(config))return false;
  if(textTypes.includes(type)&&!t.source?.trim())return false;
  if(fileTypes[type]||(type==='Digital Textbook'&&t.file)){
   if(!t.file||!t.fileKey||!(await readPdf(t.fileKey)).size)return false;
  }
  if(urlTypes.includes(type)&&!(type==='Digital Textbook'&&t.file)&&!validLearningUrl(t.source||''))return false;
  if(type==='Interactive Video'&&!readVideoInteractions(config).length)return false;
  if(editorTypes.includes(type)){
   if(!t.document)return false;
   await hydrateLearningDocuments([t.document]);
   const doc=readDocument(t.document);
   if(!doc?.pdfKey||!(await readPdf(doc.pdfKey)).size)return false;
  }
  if(!fileTypes[type]&&!textTypes.includes(type)&&!urlTypes.includes(type)&&!editorTypes.includes(type)&&!config.trim())return false;
  return true;
 }catch{return false}
}
const bindingKeys=[...pinIdentityKeys,'syllabusSnapshot','syllabusCoverage','syllabusCoverageDetail','syllabusCurriculumVersion','syllabusAuthority','syllabusReference','syllabusOwner','syllabusSourceType','syllabusEffective','syllabusStructureGenerated'] as const;
function mappingFields(c:Record<string,string>){
 return Object.keys(c).filter(k=>k.startsWith('syllabusSource:')).sort().map(k=>[k,c[k]]);
}
async function verifyAcademicReview(c:RecordRow,data:Data,pin:PinnedSyllabus){
 const problem=officialProblem(data,pin);
 if(problem)throw Error(problem);
 const coverage=syllabusCoverage(c,pin,courseTopics(c));
 if(!completeCoverage(coverage))throw Error('All prescribed syllabus topics must have configured content before recommending approval or publishing. Request revision for missing or partial coverage.');
 const draft=await readCourseDraft(c.draftPayload);
 if(!draft||draft.id!==c.id||bindingKeys.some(k=>(draft.fields[k]||'')!==(c[k]||''))||
   JSON.stringify(mappingFields(draft.fields))!==JSON.stringify(mappingFields(c))||
   JSON.stringify(draft.chapters)!==JSON.stringify(parseArray(c.structure)))
  throw Error('The saved editable course and review snapshot do not match, or the draft cannot be opened. Request revision and resubmit.');
 const covered=new Set<string>();
 for(const t of courseTopics(c)){
  const ref=topicSource(c,t.id,pin);
  if(ref&&!covered.has(ref.topic.id)&&await configuredTopic(t))covered.add(ref.topic.id);
 }
 const missing=pin.units.flatMap(u=>u.topics.filter(t=>!covered.has(t.id)).map(t=>u.name+' / '+t.name));
 if(missing.length)throw Error('Configured learning content is unavailable or incomplete: '+missing.slice(0,5).join('; ')+(missing.length>5?' (and '+(missing.length-5)+' more)':'')+'. Request revision.');
 // Bind the final decision to the exact reviewed digital content, source references and coverage.
 const reviewData=JSON.stringify([c.id,c.version,c.draftPayload,c.structure,c.structureModules,bindingKeys.map(k=>[k,c[k]||'']),mappingFields(c)]);
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(reviewData));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}
function SyllabusReview({course,data,pin}:{course:RecordRow;data:Data;pin?:PinnedSyllabus}){
 if(!course.syllabusId)return null;
 if(!pin)return <section className={s.syllabusReview}><h3>Official syllabus</h3><p role="alert" className={s.syllabusWarning}>The pinned syllabus snapshot is incomplete or inconsistent. Request revision before approval.</p></section>;
 const coverage=syllabusCoverage(course,pin,courseTopics(course)),problem=officialProblem(data,pin);
 return <section className={s.syllabusReview}>
  <h3>Official syllabus &amp; coverage</h3>
  <dl className={s.fields}>
   <div><dt>Programme</dt><dd>{pin.programme.name||pin.programme.code}</dd></div>
   <div><dt>Curriculum scheme</dt><dd>{pin.curriculum.name}</dd></div>
   <div><dt>Curriculum version</dt><dd>{pin.curriculum.version||'Not recorded'}</dd></div>
   <div><dt>Official subject</dt><dd>{pin.course.code} · {pin.course.name}</dd></div>
   <div><dt>Syllabus version</dt><dd>{pin.syllabus.version}</dd></div>
   <div><dt>Digital course version</dt><dd>{course.version||'1.0'}</dd></div>
   <div><dt>Syllabus authority</dt><dd>{pin.syllabus.owner||pin.syllabus.authority||'Not recorded'}</dd></div>
   <div><dt>Official reference</dt><dd>{pin.syllabus.reference||'Not recorded'}</dd></div>
   <div><dt>Effective date</dt><dd>{pin.syllabus.effective||'Not recorded'}</dd></div>
   <div><dt>Semester</dt><dd>{pin.mapping.semester||'Not recorded'}</dd></div>
  </dl>
  <div className={s.syllabusCoverage}>
   <strong>{coverage.percent===null?'Not evaluated':coverage.percent+'%'}</strong>
   <span>Prescribed syllabus coverage</span>
   {coverage.percent!==null&&<progress aria-label="Syllabus coverage" max={100} value={coverage.percent}/>}
  </div>
  <p>Equal unit weighting. Coverage indicates saved content readiness, not academic approval. Approval rechecks the actual saved content.</p>
  {problem&&<p role="alert" className={s.syllabusWarning}>{problem}</p>}
  {!coverage.verified&&<p role="alert" className={s.syllabusWarning}>Saved coverage is unavailable or inconsistent. Request revision and resubmit with current mappings.</p>}
  <div className={s.syllabusTable}><table><thead><tr><th>Prescribed unit</th><th>Mapped topics</th><th>Configured topics</th><th>Coverage</th><th>Pending content</th></tr></thead><tbody>{coverage.units.map(u=><tr key={u.id}>
   <td>{u.name}</td><td>{u.mapped}/{u.total}</td><td>{u.covered===null?'—':u.covered+'/'+u.total}</td><td><span className={s.syllabusStatus} data-coverage={u.status}>{u.status}</span></td><td>{(coverage.verified?u.missing:u.unmapped).join(', ')||'—'}</td>
  </tr>)}</tbody></table></div>
  <p>{coverage.supplementary} supplementary or unmapped learning item(s).</p>
  {!completeCoverage(coverage)&&<p className={s.syllabusWarning}>Approval requires every prescribed topic to have configured content.</p>}
 </section>;
}

function TopicPreview({topic}:{topic:TreeTopic}){
 const [opened,O]=useState(false),[url,U]=useState(''),[mime,M]=useState(''),[html,H]=useState(''),[error,E]=useState(''),[busy,B]=useState(false);
 useEffect(()=>{if(!opened)return;let live=true;let objectUrl='';U('');M('');H('');E('');B(true);void (async()=>{try{if(topic.document)await hydrateLearningDocuments([topic.document]);const doc=topic.document?readDocument(topic.document):undefined;const key=doc?.pdfKey||topic.fileKey;if(doc&&live)H(doc.richHtml??doc.html??'');if(key){const blob=await readPdf(key);if(!blob.size)throw Error('Empty saved file');if(live){objectUrl=URL.createObjectURL(blob);U(objectUrl);M(blob.type||(/\.pdf$/i.test(topic.file||doc?.pdfName||'')?'application/pdf':''));}}else if(topic.document&&!doc)throw Error('Document unavailable');}catch{if(live)E('Saved content is unavailable in this browser. Check the original course content.');}finally{if(live)B(false)}})();return()=>{live=false;if(objectUrl)URL.revokeObjectURL(objectUrl)}},[opened,topic.document,topic.fileKey,topic.file]);
 return <><button type="button" onClick={()=>O(v=>!v)}>{opened?'Hide Content':'View Content'}</button>{opened&&<div className={s.contentPreview}>{busy?<p>Loading saved content…</p>:<>{error&&<p role="alert">{error}</p>}{html&&<iframe sandbox="" referrerPolicy="no-referrer" title="Saved learning document" srcDoc={'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\';">'+html}/>}{url&&<>{mime.startsWith('image/')?<img src={url} alt={topic.title||'Learning image'}/>:mime.startsWith('video/')?<video controls src={url}/>:mime.startsWith('audio/')?<audio controls src={url}/>:mime==='application/pdf'&&!html?<iframe title="Saved PDF" src={`${url}#toolbar=0&navpanes=0&scrollbar=1`}/>:null}{mime!=='application/pdf'&&<a href={url} download={topic.file||'Learning content'}>Download saved content</a>}</>}{topic.source&&(/^https?:\/\//i.test(topic.source)?<a href={topic.source} target="_blank" rel="noopener noreferrer">Open learning resource</a>:<pre>{topic.source}</pre>)}{topic.config&&<pre>{topic.config}</pre>}{!url&&!html&&!topic.source&&!topic.config&&!error&&<p>No previewable learning content saved.</p>}</>}</div>}</>;
}
const nodeLabels:Record<string,Record<string,string>>={"Live Masterclass": {"agenda": "Session agenda", "type": "Session type", "duration": "Expected duration (minutes)", "provider": "Meeting platform", "date": "Session date", "start": "Start time", "end": "End time", "timezone": "Time zone", "speaker": "Speaker / host", "link": "Meeting link", "materials": "Materials / recording reference"}, "Project & Research": {"scope": "Phase scope", "method": "Methodology", "outcome": "Expected milestone outcome", "week": "Relative completion week", "review": "Review required", "deadline": "Milestone deadline", "dependency": "Milestone dependency / prerequisite", "type": "Deliverable type", "submission": "Submission format", "instructions": "Submission instructions", "revision": "Revision allowed"}, "Skill & Certification": {"proficiency": "Target proficiency", "objectives": "Skill objectives", "result": "Expected practice result"}, "Blended Learning": {"type": "Activity type", "instructions": "Activity instructions", "provider": "Meeting platform (live activity only)"}, "Video Course": {"objectives": "Learning objectives", "hours": "Estimated hours"}};
function NodeDetails({course,id}:{course:RecordRow;id:string}){const labels=course.templateRevision==='3'&&revisedNodeFields[templateOf(course)]?Object.fromEntries(revisedNodeFields[templateOf(course)].flat().map(([key,label])=>[key,label.replace(/\s*\*$/,'')])):nodeLabels[templateOf(course)]||{};const entries=Object.entries(labels).map(([key,label])=>[label,course[`${templateOf(course)}:${id}:${key}`]]).filter(([,v])=>!!v);return entries.length?<dl className={s.fields}>{entries.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>:null;}
// Read only the creator's saved text for this structure node; no separate mapping.
function readModuleOutcomes(course:RecordRow,id:string):string {
 const value=course[moduleOutcomeKey(id)];
 return typeof value==='string'&&value.trim()?value:'';
}
function ModuleOutcomes({course,id}:{course:RecordRow;id:string}){
 const text=readModuleOutcomes(course,id);
 if(!text)return null;
 return <dl className={s.moduleOutcomes}><dt>Module Outcomes</dt><dd>{text}</dd></dl>;
}
function CourseTree({course,pin}:{course:RecordRow;pin?:PinnedSyllabus}){
 const chapters=parseArray<TreeChapter>(course.structure).filter(c=>c&&typeof c==='object');
 const presets:Record<string,string[]>={
 Standard:['Chapter','Lesson','Topic'],Academic:['Unit','Topic','Subtopic'],Modular:['Module','Lesson','Topic'],Detailed:['Module','Chapter','Lesson','Topic'],
 'Day-wise':['Day','Session','Topic'],'Week-wise':['Week','Day','Session','Topic'],'Month-wise':['Month','Week','Topic'],'Semester-wise':['Semester','Module','Chapter','Topic'],'Year-wise':['Year','Term','Module','Topic'],
 Corporate:['Module','Session','Activity'],'Skill-based':['Skill','Lesson','Practice'],'Project-based':['Phase','Milestone','Deliverable'],Laboratory:['Module','Experiment','Task'],Community:['Theme','Session','Activity'],Workplace:['Phase','Week','Task','Evidence'],
 Bootcamp:['Week','Session','Task'],Medical:['System','Topic','Clinical Activity'],Simple:['Module','Activity'],Direct:['Content'],Custom:['Chapter','Lesson','Topic']
};
 const format=course.structurePreset||course.structureFormat||'Standard';const fallback=(course.templateRevision==='3'?revisedTemplates[templateOf(course)]?.names:undefined)||extendedTemplates[templateOf(course)]?.names||presets.Standard;const names=format==='Custom'?Array.from({length:Math.max(1,Math.min(4,Number(course.structureCustomDepth)||fallback.length))},(_,i)=>course['structureLevel'+(i+1)]||fallback[i]||'Content'):format==='Detailed'?['Module','Chapter',course.structureDetailedLevel3||'Lesson','Topic']:presets[format]||fallback;const detailed=names.length===4;
 const modules=parseArray<{id:string;title:string;chapterIds:string[]}>(course.structureModules).filter(m=>m&&Array.isArray(m.chapterIds));
 const topics=(l:TreeLesson)=>(Array.isArray(l.topics)?l.topics:[]).map((t,i)=><div className={s.treeLeaf} key={t.id||i}><strong>{t.title||`${names[names.length-1]} ${i+1}`}</strong><small>{[t.category,t.type,t.required,t.duration].filter(Boolean).join(' · ')}</small>{pin&&<small className={s.syllabusMapping}>{(()=>{const ref=topicSource(course,t.id,pin);return ref?'Prescribed: '+ref.unit.name+' / '+ref.topic.name:'Supplementary / unmapped'})()}</small>}{t.description&&<p>{t.description}</p>}<NodeDetails course={course} id={t.id}/><TopicPreview topic={t}/></div>);
 const branch=(c:TreeChapter,i:number)=>{const lessons=Array.isArray(c.lessons)?c.lessons:[];const content=lessons.map((l,j)=>names.length>=3?<details className={s.treeBranch} key={l.id||j} open><summary>{names[detailed?2:1]} {j+1}: {l.title}</summary><div className={s.treeChildren}><ModuleOutcomes course={course} id={l.id}/><NodeDetails course={course} id={l.id}/>{topics(l)}</div></details>:<div key={l.id||j}>{topics(l)}</div>);return names.length===1?<div key={c.id||i}>{content}</div>:<details className={s.treeBranch} key={c.id||i} open><summary>{names[detailed?1:0]} {i+1}: {c.title}</summary><div className={s.treeChildren}><ModuleOutcomes course={course} id={c.id}/><NodeDetails course={course} id={c.id}/>{content}</div></details>};
 return <div className={s.tree}>{!chapters.length&&!(detailed&&modules.length)?<p>No course structure saved.</p>:detailed&&modules.length?<>{modules.map((m,i)=><details className={s.treeBranch} key={m.id||i} open><summary>{names[0]} {i+1}: {m.title}</summary><div className={s.treeChildren}><ModuleOutcomes course={course} id={m.id}/>{chapters.filter(c=>m.chapterIds.includes(c.id)).map(branch)}</div></details>)}{chapters.filter(c=>!modules.some(m=>m.chapterIds.includes(c.id))).map(branch)}</>:chapters.map(branch)}</div>;
}
export default function CourseReviews(){
 const router=useRouter();const [session,S]=useState<ReturnType<typeof readSession>>(null),[data,D]=useState<Data>({}),[collapsed,C]=useState(false),[selected,V]=useState(''),[tab,T]=useState(0),[checks,K]=useState<Check[]>(empty),[decision,B]=useState(''),[remark,R]=useState(''),[approval,A]=useState(''),[error,E]=useState(''),[notice,N]=useState(''),[query,Q]=useState(''),[filter,F]=useState(''),[programme,P]=useState(''),[history,H]=useState(false);
 const [busy,setBusy]=useState(false);const reviewLock=useRef(false);
 useEffect(()=>{const v=readSession();if(!v?.institutionId){router.replace('/');return}S(v);D(load(v.institutionId));C(innerWidth<700)},[router]);
 const rows=(k:string)=>data[k]||[];const get=(k:string,id:string)=>rows(k).find(r=>r.id===id);const name=(k:string,id:string)=>{const r=get(k,id);return r?.name||r?.code||r?.email||id||'—'};
 const tenantType=session?.institutionId?tenantTypeFor(session.institutionId,session.tenant):'';
 const isAcademic=(c:RecordRow)=>academicFor(c,tenantType);
 const course=get('courses',selected);const sections=course?sectionsFor(course):defaultSections;
 const pin=course&&isAcademic(course)?readPinnedSyllabus(course):undefined;
 const prog=(c:RecordRow)=>isAcademic(c)?c.syllabusProgrammeId||c.assessmentProgramme||c.programme||get('curricula',c.assessmentCurriculum)?.programme||'':'';
 const syllabusReviewProblem=course&&requiresSyllabus(course,data,tenantType)?
  !pin?'The pinned syllabus snapshot is incomplete. Request revision.':
  officialProblem(data,pin)||(!completeCoverage(syllabusCoverage(course,pin,courseTopics(course)))?'Syllabus coverage must be complete before approval. Review the Structure section.':''):'';
 const allow=(action:string)=>!!session?.institutionId&&permitted(session.institutionId,session.role,session.email,'Course Management',action);
 const assigned=(c:RecordRow)=>!!session&&rows('users').some(u=>u.id===c.reviewer&&u.status==='Active'&&u.email?.toLowerCase()===session.email.toLowerCase());
 const owner=(c:RecordRow)=>!!session&&rows('users').some(u=>u.id===c.owner&&u.email?.toLowerCase()===session.email.toLowerCase()&&u.status==='Active');
 const admin=!!session&&isAdmin(session)&&adminRoles.includes(session.role);const coordinatorFor=(c:RecordRow,d:Data=data)=>!!session&&/^coordinator$/i.test(session.role)&& (d.users||[]).some(u=>/^coordinator$/i.test(u.role)&&u.status==='Active'&&u.email?.toLowerCase()===session.email.toLowerCase()&&[c.owner,c.reviewer].includes(u.id));const authorized=(c:RecordRow,d:Data=data)=>admin||coordinatorFor(c,d);const canReview=!!course&&pending.includes(course.status)&&authorized(course);const canApprove=!!course&&final.includes(course.status)&&authorized(course);
 const courses=rows('courses').filter(c=>c.status!=='Draft'&&authorized(c));
 function open(c:RecordRow){V(c.id);T(0);const saved=parse<Check[]>(c.reviewChecks,empty());K(Array.isArray(saved)&&saved.length===7?saved:empty());B(c.reviewDecision||'');R(c.reviewRemarks||'');A('');E('');N('');H(false)}
 async function persist(action:string,status:string){
  if(!session?.institutionId||!course||reviewLock.current)return;
  const institutionId=session.institutionId;
  E('');N('');reviewLock.current=true;setBusy(true);
  try{
   let latest=load(institutionId);
   let current=(latest.courses||[]).find(c=>c.id===course.id&&c.version===course.version);
   if(!current||JSON.stringify(current)!==JSON.stringify(course)){
    D(latest);throw Error('Course changed. Return to the list and reopen it.');
   }
   const reviewing=action==='Save Review Draft'||action==='Submit Review';
   const recommending=action==='Submit Review'&&decision==='approve';
   const publishing=action==='Approve & Publish'&&status==='Visible';
   if(reviewing?(!authorized(current,latest)||!pending.includes(current.status)):(!authorized(current,latest)||!final.includes(current.status)))throw Error('Permission denied.');
   if(publishing){
    const reviewed=parse<Check[]>(current.reviewChecks,[]);
    if(current.reviewDecision!=='approve'||!Array.isArray(reviewed)||reviewed.length!==7||reviewed.some(c=>c?.status!=='verified'))throw Error('A verified saved approval recommendation is required.');
   }
   const currentTenant=tenantTypeFor(institutionId,session.tenant);
   const academicBinding=requiresSyllabus(current,latest,currentTenant);
   let binding='';
   let pinned=academicBinding?readPinnedSyllabus(current):undefined;
   if(academicBinding&&(recommending||publishing)){
    if(!pinned)throw Error('The official syllabus reference is incomplete. Request revision and resubmit.');
    binding=await verifyAcademicReview(current,latest,pinned);
    if(publishing&&current.reviewAcademicBinding!==binding)throw Error('This syllabus-linked version has not been verified under the current review workflow, or its content changed after review. Request revision and resubmit.');
    // Re-read after asynchronous content checks. Do not overwrite another workspace's changes.
    const reloaded=load(institutionId),live=(reloaded.courses||[]).find(c=>c.id===current!.id&&c.version===current!.version);
    if(!live||JSON.stringify(live)!==JSON.stringify(current)) {D(reloaded);throw Error('Course changed during verification. Reopen it and try again.');}
    const activeSession=readSession();
    if(!activeSession||activeSession.institutionId!==institutionId||activeSession.email!==session.email||activeSession.role!==session.role||
      !authorized(live,reloaded)||tenantTypeFor(institutionId,session.tenant)!==currentTenant)
      throw Error('Review session or permission changed. Reopen this workspace.');
    const problem=officialProblem(reloaded,pinned);
    if(problem)throw Error(problem);
    current=live;latest=reloaded;
   }
   if(publishing){
     const family=current.courseFamily||current.id;
     const conflicting=(latest.courses||[]).some(c=>c.id!==current!.id&&(c.courseFamily||c.id)===family&&['Visible','Published','Approved'].includes(c.status)&&!c.supersededBy&&(numericVersionCompare(c.version||'1.0',current!.version||'1.0')??0)>=0);
     if(conflicting)throw Error('A same or newer digital course version is already published. Create a new revision instead.');
    }
   const now=new Date().toISOString();
   const patch:Record<string,string>=reviewing?{reviewChecks:JSON.stringify(checks),reviewDecision:decision,reviewRemarks:remark,reviewedBy:session.email,reviewAcademicBinding:binding}:{approvalRemarks:approval,approvedBy:session.email};
   const updated:RecordRow={...current,...patch,status,reviewUpdatedAt:now};
   if(status==='Visible')updated.publishedAt=now;
   const historyRecord:RecordRow={id:crypto.randomUUID(),course:current.id,version:current.version||'1.0',action,status,actor:session.email,date:now,remarks:reviewing?remark:approval,checks:JSON.stringify(checks),...(pinned?{syllabusId:pinned.syllabus.id,syllabusVersion:pinned.syllabus.version,curriculumVersion:pinned.curriculum.version||'',syllabusCoverage:current.syllabusCoverage||''}:{})};
   const family=current.courseFamily||current.id;
   const next:Data={...latest,courses:(latest.courses||[]).map(c=>c.id===current!.id&&c.version===current!.version?updated:status==='Visible'&&current!.courseFamily&&(c.courseFamily||c.id)===family&&['Visible','Published'].includes(c.status)&&!c.supersededBy?{...c,supersededBy:current!.id,supersededAt:now}:c),courseReviewHistory:[...(latest.courseReviewHistory||[]),historyRecord]};
   save(institutionId,next);D(next);N(action+' saved successfully.');
  }catch(err){E(err instanceof Error?err.message:'Unable to save review. Check browser storage.');}
  finally{reviewLock.current=false;setBusy(false);}
 }
 function submit(){if(!decision||checks.some(c=>!c.status)){E('Review all seven sections and select a decision.');return}if(checks.some(c=>c.status==='revision'&&!c.comment.trim())||(decision!=='approve'&&!remark.trim())){E('Enter required review comments and remarks.');return}if(decision==='approve'&&checks.some(c=>c.status!=='verified')){E('All sections must be verified before recommending approval.');return}persist('Submit Review',decision==='revision'?'Revision Required':'Awaiting Approval')}
 function approve(status:string){if(status==='Visible'&&(course?.reviewDecision!=='approve'||checks.some(c=>c.status!=='verified'))){E('A verified approval recommendation is required.');return}if(status!=='Visible'&&!approval.trim()){E('Enter approval remarks.');return}persist(status==='Visible'?'Approve & Publish':status==='Rejected'?'Reject':'Request Revision',status)}
 const pairs=(items:[string,string|undefined][]) => <dl className={s.fields}>{items.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'Not configured'}</dd></div>)}</dl>;
 const logout=()=>{sessionStorage.removeItem('neurolxp-course-session');router.replace('/')};
 if(!session)return <main className={shell.loading}>Opening course reviews…</main>;
 const visible=courses.filter(c=>(!filter||c.status===filter||(filter==='Approved'&&['Visible','Published','Approved'].includes(c.status)))&&(!programme||templateLabel(templateOf(c))===programme)&&`${c.name} ${c.code} ${name('users',c.owner)}`.toLowerCase().includes(query.toLowerCase()));
 const co=course?rows('cos').filter(r=>r.course===course.id):[];const targets=course&&isAcademic(course)&&prog(course)?[...rows('pos'),...rows('psos')].filter(r=>r.programme===prog(course)):[];
 return <div className={shell.shell}><Sidebar collapsed={collapsed} moduleView courseView active="review" onToggle={()=>C(!collapsed)} onNavigate={k=>router.push('/course-management?tab='+encodeURIComponent(k))} onLogout={logout}/><div className={shell.workspace}><Header institution={session.institution||''} onToggle={()=>C(!collapsed)} onLogout={logout}/><main className={s.main}><small>Dashboard / Courses / Course Reviews & Approvals</small><h1>Course Reviews & Approvals</h1>{!allow('view')&&!admin&&!courses.length?<p>Course review access is restricted.</p>:!course?<><p>Review course content, template requirements and publication readiness.</p><div className={s.stats}>{[['Total Courses',courses.length],['Pending Review',courses.filter(c=>pending.includes(c.status)||final.includes(c.status)).length],['Approved',courses.filter(c=>['Visible','Published','Approved'].includes(c.status)).length],['Revision Required',courses.filter(c=>c.status==='Revision Required').length],['Rejected',courses.filter(c=>c.status==='Rejected').length]].map(([label,count])=><section className={s.panel} key={label}><small>{label}</small><strong>{count}</strong></section>)}</div><section className={s.panel}><div className={s.filters}><label>Search<input value={query} onChange={e=>Q(e.target.value)} placeholder="Course name, code or owner"/></label><label>Template<select value={programme} onChange={e=>P(e.target.value)}><option value="">All templates</option>{Array.from(new Set(courses.map(c=>templateLabel(templateOf(c))))).map(t=><option key={t} value={t}>{t}</option>)}</select></label><label>Review Status<select value={filter} onChange={e=>F(e.target.value)}><option value="">All statuses</option>{['Pending Review','Under Review','Awaiting Approval','Revision Required','Approved','Rejected'].map(v=><option key={v}>{v}</option>)}</select></label></div></section><section className={s.panel}><h2>Review Queue ({visible.length})</h2><div className={s.table}><table><thead><tr>{['Course','Template','Owner','Version','Submitted On','Status','Action'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{visible.map(c=><tr key={c.id}><td><b>{c.name}</b><small className={s.courseCode}>{c.code}</small></td><td>{templateLabel(templateOf(c))}</td><td>{name('users',c.owner)}</td><td>{c.version||'1.0'}</td><td>{c.submittedAt?.slice(0,10)||'—'}</td><td><span className={s.status} data-status={c.status}>{c.status}</span></td><td><button onClick={()=>open(c)}>{pending.includes(c.status)&&authorized(c)?'Review':final.includes(c.status)&&authorized(c)?'Approve':'View'}</button></td></tr>)}</tbody></table></div>{!visible.length&&<p>No courses found.</p>}</section></>:<><div className={s.hero}><div><small>{course.code} · Version {course.version||'1.0'}</small><h2>{course.name}</h2><span>{templateLabel(templateOf(course))}{isAcademic(course)&&prog(course)?' · '+name('programmes',prog(course)):''} · {course.status}</span></div><button disabled={busy} onClick={()=>{V('');E('');N('')}}>Back to Reviews</button></div><section className={s.panel}>{pairs([['Course Owner',name('users',course.owner)],['Reviewer',name('users',course.reviewer)],['Submitted On',course.submittedAt]])}<div className={s.progressLabel}><strong>Review progress</strong><span>{checks.filter(c=>c.status).length} / 7 sections reviewed</span></div><div className={s.progress}><span style={{width:`${checks.filter(c=>c.status).length/7*100}%`}}/></div></section><div className={s.reviewLayout}><nav className={s.tabs} aria-label="Review sections">{sections.map((v,i)=><button className={!history&&tab===i?s.primary:''} key={v} onClick={()=>{T(i);H(false)}}><span className={s.navNumber}>{String(i+1).padStart(2,'0')}</span><span className={s.navText}>{v}<small data-check={checks[i].status}>{checks[i].status==='verified'?'Verified':checks[i].status==='revision'?'Revision required':'Pending'}</small></span></button>)}<button className={history?s.primary:''} onClick={()=>H(true)}><span className={s.navNumber}>↺</span><span className={s.navText}>Review History</span></button></nav><section className={`${s.panel} ${s.reviewContent}`}>{history?<><h2>Review History</h2>{rows('courseReviewHistory').filter(r=>r.course===course.id).slice().reverse().map(r=><article className={s.event} key={r.id}><b>{r.action}</b><p>{r.date} · {r.actor} · {r.status}</p>{isAcademic(course)&&r.syllabusVersion&&<p>Curriculum v{r.curriculumVersion||'—'} · Syllabus v{r.syllabusVersion} · Course v{r.version}{r.syllabusCoverage!==''&&r.syllabusCoverage!==undefined?' · Coverage '+r.syllabusCoverage+'%':''}</p>}<p>{r.remarks}</p></article>)}{!rows('courseReviewHistory').some(r=>r.course===course.id)&&<p>No review history yet.</p>}</>:<><h2>{sections[tab]}</h2>{tab===0?pairs([['Template',templateLabel(templateOf(course))],['Structure',course.structureFormat||'Standard']]):tab===1?pairs([['Course name',course.name],['Course code',course.code],[isAcademic(course)?'SIS / ERP ID':'Course ID (optional)',course.erp],['Category',course.category],['Course type',course.courseType],['Course nature',course.nature],...(isAcademic(course)?[['Academic level',course.academicLevel],['Lecture hours',course.lecture],['Tutorial hours',course.tutorial],['Practical hours',course.practical],['Across semesters',course.acrossSemesters]] as [string,string][]:[]),...(isAcademic(course)&&course.nature==='Credit Bearing'?[['Credit framework',name('credits',course.creditFramework)],['Credits',course.credits]] as [string,string][]:[]),...(isAcademic(course)&&templateOf(course)==='Academic & Curriculum'?[['Programme',name('programmes',prog(course))],['Curriculum',name('curricula',course.syllabusCurriculumId||course.assessmentCurriculum)]] as [string,string][]:[]),['Duration',course.duration],['Duration unit',course.durationUnit],['Level',course.level],['Language',course.language],['Delivery mode',course.deliveryMode],['Prerequisites',course.prerequisites],['Tags',course.tags],['Course summary',course.summary||course.description],['Version',course.version||'1.0'],...(pin?[['Official syllabus version',pin.syllabus.version],['Curriculum version',pin.curriculum.version]] as [string,string][]:[]),...(isAcademic(course)||templateOf(course)==='Blank Course'?[['Course objectives',course.syllabusObjectives],[isAcademic(course)?'Prescribed textbooks':'Learning resources',course.syllabusTextbooks],['Recommended readings',course.syllabusReferences]] as [string,string][]:[]),...extra(course,1,isAcademic(course))]):tab===2?<>{pairs([['Banner',course.bannerName],['Thumbnail',course.thumbnailName],['Card colour',course.color],['Card badge',course.badge]])}<div className={s.imageGrid}>{[['Banner',course.banner],['Thumbnail',course.thumbnail]].map(([label,src])=><div key={label}><h3>{label}</h3>{src?<img src={src} alt={'Course '+label.toLowerCase()}/>:<p>No image saved.</p>}</div>)}</div><div className={s.cardPreview} style={{background:/^#[0-9a-f]{6}$/i.test(course.color||'')?course.color:'#2D4CC8'}}><small>{course.code}</small><h2>{course.name}</h2><p>{course.badge||course.category}{isAcademic(course)&&course.nature==='Credit Bearing'&&course.credits?` · ${course.credits} credits`:''}</p></div></>:tab===3?<>{pairs([['Structure',course.structureFormat||'Standard'],['Topics',course.topics]])}{isAcademic(course)&&<SyllabusReview course={course} data={data} pin={pin}/>}{requiresSyllabus(course,data,tenantType)&&!course.syllabusId&&<p role="alert" className={s.syllabusWarning}>Select the applicable published or adopted syllabus for this prescribed subject in Create Course before approval.</p>}<CourseTree course={course} pin={pin}/>{isAcademic(course)&&!course.syllabusId&&<><h3>Academic Course Outline</h3><pre style={{whiteSpace:'pre-wrap',fontFamily:'inherit'}}>{syllabusText(course,data)}</pre></>}</>:tab===4?<>{pairs(extra(course,4,isAcademic(course)))}{generic(course)&&<>{pairs([['Internal',course.internal],['External',course.external],['Passing',course.passing],['External Passing',course.externalPassing],['Assessment Scheme',course.assessmentScheme],['Passing Mode',course.assessmentPassingMode]])}{isAcademic(course)&&['peos','pos','psos'].map(k=><div key={k}><h3>{k.toUpperCase()}</h3>{rows(k).filter(r=>r.programme===prog(course)&&r.status==='Approved').map(r=><p key={r.id}><b>{r.code}</b> — {r.name||r.description}</p>)}</div>)}<div className={s.table}><table><thead><tr><th>Course Outcome</th>{targets.map(t=><th key={t.id}>{t.code||t.name}</th>)}</tr></thead><tbody>{co.map(c=><tr key={c.id}><td>{c.code} – {c.name}</td>{targets.map(t=><td key={t.id}>{rows('mapping').find(m=>m.co===c.id&&m.outcome===t.id)?.strength||'0'}</td>)}</tr>)}</tbody></table></div>{!co.length&&<p>No saved course outcomes.</p>}</>}</>:tab===5?pairs([['Owner',name('users',course.owner)],['Author',name('users',course.author)],['Reviewer',name('users',course.reviewer)],['Pricing',course.pricing],['Visibility',course.visibility],['Access',course.access],['Completion',course.completion],['Policy',course.policy],['Default enrolment',course.enrolment],...(course.pricing==='Subscription'?[['Price',course.price]] as [string,string][]:[]),['Release date',course.release],...extra(course,5,isAcademic(course))]):pairs(sections.slice(0,6).map((v,i)=>[v,checks[i].status||'Pending']))}<hr/><h3 className={s.sectionHeading}>Section Review</h3>{!canReview&&<p className={s.helper}>Read-only: {pending.includes(course.status)?'Review requires the active Course Owner, assigned Coordinator reviewer or Institution Admin.':['Approved','Visible','Published'].includes(course.status)?'This course is already approved or published. Completed reviews are read-only.':course.status==='Awaiting Approval'?'Section review is complete. Use Final Approval below.':`Section review is unavailable while the course status is ${course.status}.`}</p>}<fieldset disabled={!canReview||busy}><div className={s.radios}>{['verified','revision'].map(v=><label key={v}><input type="radio" name="section-review" checked={checks[tab].status===v} onChange={()=>K(old=>old.map((c,i)=>i===tab?{...c,status:v}:c))}/>{v==='verified'?'Verified':'Revision Required'}</label>)}</div><label>Review Comments<textarea maxLength={250} value={checks[tab].comment} onChange={e=>K(old=>old.map((c,i)=>i===tab?{...c,comment:e.target.value}:c))}/></label><small>{checks[tab].comment.length} / 250</small></fieldset><div className={s.footer}><button disabled={tab===0} onClick={()=>T(tab-1)}>Back</button><button disabled={tab===6} onClick={()=>T(tab+1)}>Next Section</button></div></>}</section></div>{canReview&&<section className={`${s.panel} ${s.decisionPanel}`}><h2>Final Review Decision</h2>{syllabusReviewProblem&&<p className={s.syllabusWarning}>{syllabusReviewProblem}</p>}<label>Decision<select disabled={busy} value={decision} onChange={e=>B(e.target.value)}><option value="">Select decision</option><option value="approve">Recommend Approval</option><option value="revision">Request Revision</option><option value="reject">Recommend Rejection</option></select></label><label>Overall Remarks<textarea maxLength={250} disabled={busy} value={remark} onChange={e=>R(e.target.value)}/></label><small>{remark.length} / 250</small><div className={s.footer}><button disabled={busy} onClick={()=>persist('Save Review Draft','Under Review')}>Save Review Draft</button><button className={s.primary} disabled={busy} onClick={submit}>{busy?'Checking…':'Submit Review'}</button></div></section>}{canApprove&&<section className={`${s.panel} ${s.decisionPanel}`}><h2>Final Approval</h2>{syllabusReviewProblem&&<p className={s.syllabusWarning}>{syllabusReviewProblem}</p>}{pin&&!course.reviewAcademicBinding&&<p className={s.syllabusWarning}>This syllabus-linked course needs a verified review before publication. Request revision and resubmit.</p>}<p>Recommendation: {course.reviewDecision}</p><p>{course.reviewRemarks}</p><label>Approval Remarks<textarea maxLength={250} disabled={busy} value={approval} onChange={e=>A(e.target.value)}/></label><div className={s.footer}><button disabled={busy} onClick={()=>approve('Rejected')}>Reject</button><button disabled={busy} onClick={()=>approve('Revision Required')}>Request Revision</button><button className={s.primary} disabled={busy||course.reviewDecision!=='approve'} onClick={()=>approve('Visible')}>{busy?'Checking…':'Approve & Publish'}</button></div></section>}{course.status==='Revision Required'&&(admin||owner(course))&&<section className={s.panel}><h2>Revision Feedback</h2><p>{course.reviewRemarks}</p><p>{course.approvalRemarks}</p><button onClick={()=>router.push('/course-management/create-course?draft='+encodeURIComponent(course.id))}>Edit Course & Resubmit</button></section>}{error&&<p role="alert" className={s.error}>{error}</p>}{notice&&<p role="status" className={s.success}>{notice}</p>}</>}</main></div></div>
}
