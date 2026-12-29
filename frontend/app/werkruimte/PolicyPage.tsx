import { Icon } from "./parts";

export function PolicyPage({
  type,
  onBack,
}: {
  type: "privacy" | "terms" | "quality";
  onBack: () => void;
}) {
  const content = {
    privacy: {
      eyebrow: "PRIVACY / DEMOBELEID",
      title: "Deel alleen wat nodig is voor uw belastingvraag.",
      intro:
        "Deze publieke proefversie is geen beveiligde productieomgeving. Gebruik uitsluitend fictieve gegevens. De onderstaande principes beschrijven de bedoelde werking, niet een al volledig ingevoerde aanpak voor de AVG.",
      sections: [
        ["Wat de demo doet", "Vrije tekst wordt lokaal op herkenbare persoonsgegevens gecontroleerd. U ziet origineel en geanonimiseerd naast elkaar en moet de anonimisering zelf goedkeuren voordat de vraag verdergaat."],
        ["Wat de demo niet doet", "GitHub Pages biedt geen accountbeveiliging, versleutelde dossieropslag of gecontroleerde documentverwerking. Bestanden worden in deze versie niet geüpload; alleen bestandsnaam en grootte worden lokaal getoond."],
        ["Principe voor de uiteindelijke versie", "De oorspronkelijke informatie van de klant en de geanonimiseerde versie voor de specialist blijven strikt gescheiden. Alleen noodzakelijke gegevens gaan naar een specialist. Bewaartermijnen, verwijdering, inzage en afspraken met dienstverleners moeten vóór een echte proef formeel zijn ingericht."],
      ],
    },
    terms: {
      eyebrow: "PLATFORMROL / CONCEPT",
      title: "Duidelijk over wie wat doet.",
      intro:
        "Fiscale Lijn is ontworpen als bemiddelaar en tussenpartij voor vraaginvoer, keuze van een specialist, betaling en facturatie. De specialist geeft het definitieve advies en is daarvoor verantwoordelijk binnen de afgesproken afbakening.",
      sections: [
        ["Rol van het platform", "Het platform ordent de vraag, ondersteunt anonimisering, legt uit waarom een specialist past en regelt de betaling. Een AI-concept is nooit zelfstandig advies en wordt niet als eindantwoord geleverd."],
        ["Rol van de specialist", "De gekozen specialist controleert feiten, aannames en bronnen, benoemt onzekerheden en levert het eindantwoord. Beroepskwalificaties en aansprakelijkheidsdekking moeten vóór toelating tot de uiteindelijke versie zijn gecontroleerd."],
        ["Prijs en meerwerk", "De klant ziet vóór betaling een vaste totaalprijs exclusief btw. Extra vragen mogen de prijs alleen verhogen als het platform de noodzaak controleert en de klant daarna expliciet akkoord gaat."],
      ],
    },
    quality: {
      eyebrow: "KWALITEIT / CONCEPTKADER",
      title: "Een controleerbaar antwoord, niet alleen een overtuigend antwoord.",
      intro:
        "Kwaliteit bestaat hier uit aantoonbare vakkennis, passende ervaring, brononderbouwing, transparante onzekerheid en een duidelijke route als iets misgaat.",
      sections: [
        ["Toelating van specialisten", "Voor de uiteindelijke versie worden identiteit, relevante opleiding of registratie, specialisaties, ervaring en beroepsaansprakelijkheidsverzekering gecontroleerd. Beoordelingen tellen pas mee na een afgeronde opdracht."],
        ["Vaste antwoordstructuur", "Elk eindantwoord bevat: kort antwoord, betekenis voor de onderneming, concrete actie, uiterste datum, onzekerheden, bronnen en het moment waarop aanvullende hulp nodig is."],
        ["Klacht of twijfel", "De klant moet een antwoord kunnen markeren, een inhoudelijke reactie ontvangen en waar nodig hulp van het platform kunnen inschakelen. Doorlooptijden, herbeoordeling en eventuele terugbetaling worden vóór de betaalde proef in een klachtenregeling vastgelegd."],
      ],
    },
  }[type];

  return (
    <section className="page policy-page">
      <button className="back" onClick={onBack}>← Terug naar start</button>
      <div className="policy-hero">
        <p className="eyebrow">{content.eyebrow}</p>
        <h1>{content.title}</h1>
        <p>{content.intro}</p>
      </div>
      <div className="policy-sections">
        {content.sections.map(([title, text], index) => (
          <article key={title}>
            <span>0{index + 1}</span>
            <div><h2>{title}</h2><p>{text}</p></div>
          </article>
        ))}
      </div>
      <div className="policy-warning"><Icon n="shield" /><span><strong>Belangrijk voor deze proefversie</strong>Deze pagina is een product- en beleidsconcept, geen juridisch advies en geen vervanging voor definitieve voorwaarden, privacyverklaring of klachtenregeling.</span></div>
    </section>
  );
}
