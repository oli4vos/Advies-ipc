import { useRef, useState } from "react";
import { findSensitiveData } from "../lib/anonymisation";
import type { IntakeForm, UploadedAttachment } from "../lib/case-model";
import { ExampleButton, formatFileSize, Icon } from "./parts";

export function Intake({
  form,
  setForm,
  publicDemo,
  onSubmit,
  onCancel,
}: {
  form: IntakeForm;
  setForm: (v: IntakeForm) => void;
  publicDemo: boolean;
  onSubmit: (e: React.FormEvent, attachments: UploadedAttachment[]) => void;
  onCancel: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [fileError, setFileError] = useState("");
  const [demoAcknowledged, setDemoAcknowledged] = useState(false);
  const [demoInputError, setDemoInputError] = useState("");
  const set = (k: keyof IntakeForm, v: string) => {
    setForm({ ...form, [k]: v });
    setDemoInputError("");
  };
  const addFiles = (files: FileList | File[]) => {
    const nextFiles = Array.from(files);
    const allowed = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/png", "image/jpeg"];
    const rejected = nextFiles.find((file) => !allowed.includes(file.type) || file.size > 10 * 1024 * 1024);
    if (rejected) {
      setFileError("Gebruik pdf, Word, png of jpg-bestanden van maximaal 10 MB per bestand.");
      return;
    }
    setFileError("");
    setAttachments((current) => [
      ...current,
      ...nextFiles.map((file) => ({ id: `${file.name}-${file.size}-${file.lastModified}`, name: file.name, size: file.size, type: file.type, file })),
    ].filter((file, index, all) => all.findIndex((candidate) => candidate.id === file.id) === index).slice(0, 5));
  };
  const handleSubmit = (event: React.FormEvent) => {
    if (publicDemo) {
      const inputForSafetyCheck = [
        form.title,
        form.description,
        form.question,
        form.externalAi,
        ...attachments.map((file) => file.name),
      ].join("\n");
      const findings = findSensitiveData(inputForSafetyCheck);
      if (!demoAcknowledged) {
        event.preventDefault();
        setDemoInputError("Bevestig eerst dat u uitsluitend fictieve gegevens gebruikt.");
        return;
      }
      if (findings.length > 0) {
        event.preventDefault();
        setDemoInputError(
          `Deze publieke demo verwerkt geen herkenbare gegevens. Controleer: ${findings
            .map((finding) => finding.label.toLowerCase())
            .join(", ")}.`,
        );
        return;
      }
    }
    onSubmit(event, attachments);
  };
  const fillExample = () =>
    setForm({
      ...form,
      title: "Btw op advies en online training",
      description:
        "Mijn eenmanszaak verkoopt adviesuren en een online training aan Nederlandse zakelijke klanten. Voor het advies bereken ik 21% btw. Een AI-tool zegt dat de training mogelijk is vrijgesteld, maar ik weet niet of dat klopt. Volgende maand moet ik aangifte doen.",
      question:
        "Welk btw-tarief geldt voor de online training en hoe moet ik dit op mijn factuur en aangifte verwerken?",
      category: "Btw",
      year: "2025",
      clientType: "Eenmanszaak",
      externalAi:
        "Een eerder AI-antwoord zei dat online onderwijs altijd is vrijgesteld van btw, maar noemde geen voorwaarden of bron. Kunnen jullie dit controleren?",
    });
  return (
    <section className="page narrow">
      <div className="page-head">
        <div>
          <p className="eyebrow">MKB / GRATIS EERSTE BEOORDELING</p>
          <h1>Vertel wat er speelt in uw bedrijf.</h1>
          <p>
            Plak gerust een brief, e-mail, losse notities of een eerder
            AI-antwoord. U hoeft de belastingregels of juiste categorie niet te kennen.
          </p>
        </div>
        <button className="text-button" onClick={onCancel}>
          Annuleren
        </button>
      </div>
      <form className="form" onSubmit={handleSubmit}>
        <div className="example-callout">
          <div>
            <strong>Even zien hoe dit werkt?</strong>
            <span>Vul een realistische fictieve casus in en pas daarna zelf aan.</span>
            <small className="draft-status"><Icon n="check" /> Uw concept wordt automatisch bewaard in deze browser.</small>
          </div>
          <ExampleButton onClick={fillExample} />
        </div>
        <label className="free-input">
          <span>
            Wat speelt er? <small>verplicht</small> <ExampleButton onClick={fillExample} label="Voorbeeld" />
          </span>
          <textarea
            required
            rows={10}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Bijvoorbeeld: 'Mijn eenmanszaak verkoopt advies en een online cursus. Ik twijfel over de btw...'. Alles wat relevant lijkt mag hier eerst in. Laat namen en persoonsgegevens weg."
          />
          <small className="helper">
            <Icon n="file" /> U hoeft zelf nog geen titel, categorie of fiscale
            samenvatting te maken.
          </small>
        </label>
        <details className="intake-more">
          <summary>
            <span>Meer details toevoegen <small>optioneel</small></span>
            <span className="intake-more-hint">Wij vullen dit later ook aan</span>
          </summary>
          <div className="intake-more-body">
            <div className="form-grid">
              <label>
                Voorlopige titel <small>optioneel</small> <ExampleButton onClick={() => set("title", "Btw op advies en online cursus")} label="Voorbeeld" />
                <input
                  value={form.title}
                  onChange={(e) => set("title", e.target.value)}
                  placeholder="Bijv. btw op online cursus"
                />
              </label>
              <label>
                Waar lijkt uw vraag over te gaan? <small>optioneel</small>
                <select
                  value={form.category}
                  onChange={(e) => set("category", e.target.value)}
                >
                  <option>Weet ik niet</option>
                  <option value="Btw">Btw & facturen</option>
                  <option value="Loonheffingen">Personeel & loon</option>
                  <option value="Inkomstenbelasting">Winst & inkomstenbelasting</option>
                  <option value="Vennootschapsbelasting">BV & vennootschapsbelasting</option>
                  <option value="Internationaal">Internationaal ondernemen</option>
                  <option value="Bezwaar">Brief, aanslag of bezwaar</option>
                </select>
              </label>
            </div>
            <label>
              Als u één ding zeker wilt weten <small>optioneel</small> <ExampleButton onClick={() => set("question", "Welk btw-tarief geldt en hoe verwerk ik dit op de factuur en aangifte?")} label="Voorbeeld" />
              <textarea
                rows={3}
                value={form.question}
                onChange={(e) => set("question", e.target.value)}
                placeholder="Schrijf dit alleen als u het al scherp heeft. Anders structureren wij dit later."
              />
            </label>
            <div className="form-grid">
              <label>
                Belastingjaar <small>optioneel</small>
                <select
                  value={form.year}
                  onChange={(e) => set("year", e.target.value)}
                >
                  <option>2025</option>
                  <option>2024</option>
                  <option>2026</option>
                  <option>Weet ik niet</option>
                </select>
              </label>
              <label>
                Type klant <small>optioneel</small>
                <select
                  value={form.clientType}
                  onChange={(e) => set("clientType", e.target.value)}
                >
                  <option>Eenmanszaak</option>
                  <option>Bv</option>
                  <option>Werkgever</option>
                  <option>Stichting/vereniging</option>
                  <option>Particulier</option>
                  <option>Weet ik niet</option>
                </select>
              </label>
            </div>
          </div>
        </details>
        <label className="external">
          <span>
            AI-antwoord dat u al elders heeft gekregen <small>optioneel</small> <ExampleButton onClick={() => set("externalAi", "Een eerder AI-antwoord zei dat online onderwijs altijd is vrijgesteld van btw, maar noemde geen voorwaarden of bron. Kunnen jullie dit controleren?")} label="Voorbeeld" />
          </span>
          <textarea
            rows={5}
            value={form.externalAi}
            onChange={(e) => set("externalAi", e.target.value)}
            placeholder="Plak hier bijvoorbeeld een antwoord uit ChatGPT, Claude of een ander hulpmiddel. Dit blijft zichtbaar als informatie van de klant en wordt apart gecontroleerd."
          />
          <small className="helper">
            <Icon n="file" /> Wij nemen dit antwoord niet automatisch over.
          </small>
        </label>
        <div className="upload-block">
          <div className="field-heading">
            <span>Documenten toevoegen <small>optioneel</small></span>
            <small>maximaal 5 bestanden</small>
          </div>
          <div
            className={`dropzone${isDragging ? " is-dragging" : ""}`}
            onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
            onDrop={(event) => { event.preventDefault(); setIsDragging(false); addFiles(event.dataTransfer.files); }}
          >
            <Icon n="file" />
            <div>
              <strong>Sleep bestanden hierheen</strong>
              <span>of kies een bestand vanaf uw apparaat</span>
            </div>
            <button type="button" className="button secondary compact" onClick={() => fileInput.current?.click()}>Bestand kiezen</button>
            <input ref={fileInput} type="file" className="visually-hidden" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.currentTarget.value = ""; }} />
          </div>
          <small className="helper"><Icon n="shield" /> Documenten zijn in deze publieke demo alleen lokaal als bestandsnaam zichtbaar en worden niet naar cloudopslag gestuurd. Deel geen echte persoonsgegevens.</small>
          {fileError && <span className="upload-error">{fileError}</span>}
          {attachments.length > 0 && <div className="attachment-list" aria-label="Geselecteerde documenten">
            {attachments.map((file) => <div className="attachment-row" key={file.id}><Icon n="file" /><span><b>{file.name}</b><small>{formatFileSize(file.size)}</small></span><button type="button" className="text-button" onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))}>Verwijder</button></div>)}
          </div>}
        </div>
        <div className="privacy-note">
          <Icon n="shield" />
          <div>
            <strong>Publieke demo: gebruik alleen fictieve gegevens.</strong>
            <span>
              Deze GitHub Pages-versie heeft geen veilige opslag, authenticatie
              of productie-anonimisering. Verwijder namen, adressen,
              telefoonnummers, BSN's, KvK-nummers en andere vertrouwelijke
              gegevens.
            </span>
          </div>
        </div>
        {publicDemo && (
          <label className="demo-consent">
            <input
              type="checkbox"
              checked={demoAcknowledged}
              onChange={(event) => {
                setDemoAcknowledged(event.target.checked);
                setDemoInputError("");
              }}
            />
            <span>
              Ik begrijp dat dit een publieke demo is en gebruik uitsluitend fictieve
              gegevens en voorbeeldbestanden.
            </span>
          </label>
        )}
        {demoInputError && (
          <div className="demo-input-error" role="alert">
            <Icon n="shield" />
            <span>{demoInputError}</span>
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="button secondary" onClick={onCancel}>
            Terug
          </button>
          <button className="button primary" type="submit" disabled={publicDemo && !demoAcknowledged}>
            Eerste beoordeling maken <Icon n="arrow" />
          </button>
        </div>
      </form>
    </section>
  );
}
