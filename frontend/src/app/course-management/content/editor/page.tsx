import { Suspense } from "react";
import TextEditor from "../../../../modules/content-management/text-editor/TextEditor";

export default function TextEditorPage() {
  return (
    <Suspense fallback={<div>Loading editor...</div>}>
      <TextEditor />
    </Suspense>
  );
}