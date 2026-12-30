import s from "./workshop.module.css";
import { lessons, references } from "./lessons";

function Guide({ lang }) {
  return (
    <a
      className={s.guide}
      href={lang === "fr" ? "/fiche-maison.pdf" : "/home-guide.pdf"}
      download
    >
      {lessons[lang].download} <span aria-hidden="true">↓</span> PDF
    </a>
  );
}

export function Reading({ lang }) {
  return (
    <>
      <p className={s.reading}>
        {lessons[lang].source}{" "}
        {references.map(([label, url]) => (
          <a href={url} key={label} target="_blank" rel="noreferrer">
            {label} ↗
          </a>
        ))}
      </p>
      <Guide lang={lang} />
    </>
  );
}

export default function Workshop({ lang, frame, restart }) {
  const t = lessons[lang];
  const { index, response, ended } = frame;
  const scene = t.scenes[index];
  const [main, soft] = response ? scene.amir : scene.mom;
  return (
    <div className={s.lesson} data-step={index} data-response={response} data-ended={ended}>
      <div className={s.inner}>
        <div aria-live="polite" aria-atomic="true">
          <div className={s.caption} key={index + "-" + response}>
            <div className={s.label}>
              <span>
                0{index + 1} / 0{t.scenes.length}
              </span>
              {response ? t.amir : t.mom}
            </div>
            <h2>
              {main}
              <br />
              <em>{soft}</em>
            </h2>
            {response && <p>{scene.action}</p>}
          </div>
        </div>
        {ended && (
          <div className={s.end}>
            <Guide lang={lang} />
            <button onClick={restart}>
              {t.restart} <span aria-hidden="true">↺</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
