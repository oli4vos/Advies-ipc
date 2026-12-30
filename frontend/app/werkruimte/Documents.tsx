import type { CaseItem } from "../lib/case-model";
import { workspaceLabels } from "../platform/workspace-labels";
import { Block, formatFileSize, Icon } from "./parts";

const copy = workspaceLabels.detail;

/** Documents of a case, each with the truth about who can read it. */
export function Documents({
  item,
  customer,
  download,
}: {
  item: CaseItem;
  customer: boolean;
  download: (code: string, attachmentId: string, filename: string) => void;
}) {
  const documents = item.attachments ?? [];
  const hidden = customer ? 0 : (item.privateAttachments ?? 0);
  if (documents.length === 0 && hidden === 0) return null;
  const access = (shared?: boolean) => {
    if (!customer) return copy.documentForExpert;
    return shared ? copy.documentShared : copy.documentPrivate;
  };
  return (
    <Block title={copy.documents} note={documents.length > 0 ? copy.documentsNote : undefined}>
      {documents.length > 0 && (
        <div className="attachment-list" role="group" aria-label={copy.documentsAria}>
          {documents.map(({ id, name, size, remoteId, sharedWithExpert }) => (
            <div className="attachment-row" key={id}>
              <Icon n="file" />
              <span>
                <b>{name}</b>
                <small>{formatFileSize(size)} · {access(sharedWithExpert)}</small>
                {!remoteId && <small>{copy.documentLocal}</small>}
              </span>
              {remoteId && (
                <button
                  type="button"
                  className="text-button"
                  aria-label={`${copy.download} ${name}`}
                  onClick={() => download(item.id, remoteId, name)}
                >
                  {copy.download}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {hidden > 0 && <p className="muted">{copy.documentsPrivate(hidden)}</p>}
      {documents.some(({ remoteId }) => remoteId) && (
        <small className="helper"><Icon n="shield" /> {copy.documentsWarning}</small>
      )}
    </Block>
  );
}
