"use client";
import { useRef, useState } from "react";
import { FILE_ACCEPT, MAX_FILES, MAX_FILE_MB } from "../../hooks/use-intake";
import type { UploadedAttachment } from "../../lib/case-model";
import { formatFileSize } from "../format";
import { labels } from "../labels";

/** Choose or drop documents. The button opens the native picker, so it works by keyboard. */
export function DocumentPicker({
  attachments,
  errors,
  publicDemo,
  onAdd,
  onShare,
  onRemove,
}: {
  attachments: UploadedAttachment[];
  errors: string[];
  publicDemo: boolean;
  onAdd: (files: File[]) => void;
  onShare: (id: string, share: boolean) => void;
  onRemove: (id: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [dragging, setDragging] = useState(false);
  const text = labels.intake;

  return (
    <fieldset className="lp-field" aria-describedby="lp-files-help">
      <legend>
        {text.documents} <small className="lp-mark">({text.optionalMark})</small>
      </legend>
      <div
        className={`lp-dropzone${dragging ? " is-dragging" : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          onAdd(Array.from(event.dataTransfer.files));
        }}
      >
        <p>
          <strong>{text.documentsDrop}</strong> {text.documentsOr}
        </p>
        <button
          type="button"
          className="lp-button lp-button-secondary"
          ref={button}
          onClick={() => input.current?.click()}
          aria-describedby="lp-files-help"
        >
          {text.documentsChoose}
        </button>
        <input
          ref={input}
          type="file"
          className="lp-visually-hidden"
          accept={FILE_ACCEPT}
          multiple
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => {
            onAdd(Array.from(event.target.files ?? []));
            // Allows choosing the same file again after removing it.
            event.target.value = "";
          }}
        />
      </div>
      <span className="lp-help" id="lp-files-help">
        {text.documentsHelp(MAX_FILES, MAX_FILE_MB)} {publicDemo && text.documentsDemo}
      </span>
      {errors.length > 0 && (
        <ul className="lp-file-errors" role="alert">
          {errors.map((error) => (
            <li className="lp-error" key={error}>{error}</li>
          ))}
        </ul>
      )}
      {attachments.length > 0 && <span className="lp-help">{text.documentShareHelp}</span>}
      {attachments.length > 0 && (
        <ul className="lp-files" aria-label={text.documentsSelected}>
          {attachments.map((file, index) => (
            <li key={file.id}>
              <span className="lp-file-name" id={`file-${index}`}>
                {file.name} <small>{formatFileSize(file.size)}</small>
              </span>
              <button
                type="button"
                className="lp-link-button"
                aria-label={text.documentRemoveAria(file.name)}
                onClick={() => {
                  onRemove(file.id);
                  button.current?.focus();
                }}
              >
                {text.documentRemove}
              </button>
              <label className="lp-consent">
                <input
                  type="checkbox"
                  checked={Boolean(file.sharedWithExpert)}
                  aria-describedby={`file-${index}`}
                  onChange={(event) => onShare(file.id, event.target.checked)}
                />
                <span>{text.documentShare}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
