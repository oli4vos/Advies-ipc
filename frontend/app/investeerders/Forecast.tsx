"use client";
import { useState, type ReactNode } from "react";

export type ForecastRow = {
  year: string;
  focus: string;
  monthlyCases: string;
  aov: string;
  gmv: string;
  revenue: string;
  /** Bar width in percent of the best year. */
  share: number;
  opex: string;
  margin: string;
  positive: boolean;
};

export type ForecastScenario = {
  id: string;
  label: string;
  note: string;
  finalRevenue: string;
  rows: ForecastRow[];
};

/** Scenario switch over figures that were calculated and formatted at build time. */
export function Forecast({
  scenarios,
  initial,
  children,
}: {
  scenarios: ForecastScenario[];
  initial: string;
  children?: ReactNode;
}) {
  const [selected, setSelected] = useState(initial);
  const scenario = scenarios.find((item) => item.id === selected) || scenarios[0];
  return (
    <section className="forecast-section">
      <div className="forecast-head">
        <div>
          <p className="eyebrow">VIJFJARENPLAN</p>
          <h2>Een toetsbaar pad naar {scenario.finalRevenue} jaarlijkse platformomzet.</h2>
          <p>{scenario.note}</p>
        </div>
        <div className="scenario-control" role="group" aria-label="Kies financieel scenario">
          {scenarios.map((item) => (
            <button
              key={item.id}
              type="button"
              className={item.id === scenario.id ? "active" : ""}
              aria-pressed={item.id === scenario.id}
              onClick={() => setSelected(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      <div className="forecast-table-wrap">
        <table className="forecast-table">
          <thead>
            <tr>
              <th>Periode</th>
              <th>Casussen / maand</th>
              <th>Gem. opdracht</th>
              <th>Totale opdrachtwaarde per jaar</th>
              <th>Platformomzet per jaar</th>
              <th>Jaarlijkse bedrijfskosten</th>
              <th>Ruimte op jaarbasis</th>
            </tr>
          </thead>
          <tbody>
            {scenario.rows.map((row) => (
              <tr key={row.year}>
                <td>
                  <strong>{row.year}</strong>
                  <small>{row.focus}</small>
                </td>
                <td>{row.monthlyCases}</td>
                <td>{row.aov}</td>
                <td>{row.gmv}</td>
                <td className="arr-cell">
                  <b>{row.revenue}</b>
                  <span>
                    <i style={{ width: `${row.share}%` }} />
                  </span>
                </td>
                <td>{row.opex}</td>
                <td className={row.positive ? "positive" : "negative"}>{row.margin}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </section>
  );
}
