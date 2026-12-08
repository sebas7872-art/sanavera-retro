import * as React from "react";
import { useEffect, useState } from "react";
import { Disc3, Gamepad2, LoaderCircle, Play, Search, Star } from "lucide-react";
import {
  coverUrl,
  getSystem,
  resolvePlayable,
  searchShelf,
  SYSTEMS,
  type GameDoc,
  type SystemId,
} from "../lib/cabinet";
import "./retro-shelf.css";

type Saved = GameDoc & { sys: SystemId };
type Props = { sys: string; favorites: boolean; home: string };
const FAV_KEY = "vitrina.favs";

function readFavorites(): Saved[] {
  try {
    const saved = JSON.parse(localStorage.getItem(FAV_KEY) || "[]");
    return Array.isArray(saved)
      ? saved.filter(
          (v) => v && typeof v.title === "string" && v.id && SYSTEMS.some((s) => s.id === v.sys),
        )
      : [];
  } catch {
    return [];
  }
}
function pageLink(sys: string, favorites: boolean, home: string) {
  return home + "?" + new URLSearchParams(favorites ? { sys, fav: "1" } : { sys });
}
function playerLink(sys: string, back: string, params: Record<string, string>) {
  return "./player.html?" + new URLSearchParams({ sys, back, ...params });
}

export function RetroShelf({ sys, favorites, home }: Props) {
  const system = getSystem(sys);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [games, setGames] = useState<GameDoc[]>([]),
    [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [retry, setRetry] = useState(0),
    [opening, setOpening] = useState("");
  const [launchError, setLaunchError] = useState("");
  const back = pageLink(system.id, favorites, home);
  useEffect(() => {
    setSaved(readFavorites());
    function returned() {
      setOpening("");
    }
    window.addEventListener("pageshow", returned);
    return () => window.removeEventListener("pageshow", returned);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setQuery(text.trim());
    }, 240);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => {
    if (favorites) return;
    let current = true;
    setLoading(true);
    setError("");
    setLaunchError("");
    if (page === 1) {
      setGames([]);
      setMore(false);
    }
    searchShelf(system, query, page)
      .then((result) => {
        if (!current) return;
        setGames((old) => {
          if (page === 1) return result.games;
          const seen = new Set(old.map((game) => game.id));
          return old.concat(result.games.filter((game) => !seen.has(game.id)));
        });
        setMore(result.more);
      })
      .catch(() => {
        if (current) setError("No se pudo cargar el catálogo de Internet Archive.");
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [system, query, page, favorites, retry]);

  function toggle(game: Saved) {
    const exists = saved.some((v) => v.id === game.id && v.sys === game.sys);
    const next = exists
      ? saved.filter((v) => v.id !== game.id || v.sys !== game.sys)
      : [game, ...saved].slice(0, 80);
    setSaved(next);
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(next));
    } catch {
      /* The selection lives for this session. */
    }
  }
  async function launch(game: Saved) {
    if (opening) return;
    const key = game.sys + "/" + game.id;
    setOpening(key);
    setLaunchError("");
    try {
      const { url, file } = await resolvePlayable(game.id, getSystem(game.sys));
      window.location.assign(
        playerLink(game.sys, back, { url, name: file.split("/").pop() || file, title: game.title }),
      );
    } catch (e) {
      setOpening("");
      setLaunchError(e instanceof Error ? e.message : "No se pudo abrir el juego.");
    }
  }
  const available = favorites
    ? saved.filter((g) => g.title.toLowerCase().includes(text.trim().toLowerCase()))
    : games.map((g) => ({ ...g, sys: system.id }));
  return (
    <main className="retro-shelf">
      <div className="shelf-wrap">
        <header className="shelf-brand">
          <img src="./logo.jpg" alt="" width="46" height="46" />
          <h1>
            Sanavera <em>Retro</em>
          </h1>
          <a
            className={"saved-link" + (favorites ? " active" : "")}
            href={pageLink(system.id, !favorites, home)}
            aria-current={favorites ? "page" : undefined}
          >
            <Star size={17} fill={favorites ? "currentColor" : "none"} /> Guardados
          </a>
        </header>
        <div className="shelf-heading">
          <h2>{favorites ? "Tus guardados" : "Sala de juegos"}</h2>
          <a className="shelf-local" href={playerLink(system.id, back, { local: "1" })}>
            <Disc3 size={19} /> Abrir archivo
          </a>
        </div>
        <nav className="system-tabs" aria-label="Consolas">
          {SYSTEMS.map((s) => (
            <a
              key={s.id}
              aria-current={!favorites && s.id === system.id ? "page" : undefined}
              href={pageLink(s.id, false, home)}
            >
              {s.label}
            </a>
          ))}
        </nav>
        <label className="shelf-search">
          <Search size={18} />
          <input
            type="search"
            aria-label="Buscar juego"
            placeholder={favorites ? "Buscar en guardados" : "Buscar en " + system.label}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        {launchError && (
          <p role="alert" className="shelf-message">
            {launchError}
          </p>
        )}
        {!favorites && error && (
          <div className="shelf-message" role="alert">
            {error} <button onClick={() => setRetry((v) => v + 1)}>Reintentar</button>
          </div>
        )}
        <ul className="game-grid">
          {available.map((game) => {
            const key = game.sys + "/" + game.id;
            const isSaved = saved.some((g) => g.id === game.id && g.sys === game.sys);
            return (
              <li key={key} className="game-card">
                <button
                  className="game-launch"
                  disabled={!!opening}
                  onClick={() => launch(game)}
                  aria-label={"Jugar a " + game.title}
                >
                  <span className="game-cover">
                    <Gamepad2 aria-hidden="true" />
                    <img
                      src={coverUrl(game.id)}
                      loading="lazy"
                      alt=""
                      onError={(e) => {
                        e.currentTarget.hidden = true;
                      }}
                    />
                    <span className="game-play">
                      {opening === key ? (
                        <LoaderCircle className="shelf-spin" size={15} />
                      ) : (
                        <Play size={14} fill="currentColor" />
                      )}
                      {opening === key ? "Abriendo" : "Jugar"}
                    </span>
                  </span>
                  <span className="game-info">
                    <small>
                      {getSystem(game.sys).label}
                      {game.year ? " · " + game.year : ""}
                    </small>
                    <strong>{game.title}</strong>
                  </span>
                </button>
                <button
                  className="game-save"
                  aria-pressed={isSaved}
                  aria-label={(isSaved ? "Quitar de guardados: " : "Guardar: ") + game.title}
                  onClick={() => toggle(game)}
                >
                  <Star size={19} fill={isSaved ? "currentColor" : "none"} />
                </button>
              </li>
            );
          })}
        </ul>
        {!favorites && loading && (
          <p role="status" className="shelf-message">
            <LoaderCircle className="shelf-spin" size={17} /> Cargando juegos…
          </p>
        )}
        {!available.length && (favorites || (!loading && !error)) && (
          <p className="shelf-message">
            {favorites && !text
              ? "Los juegos que marques con la estrella aparecen acá."
              : "No hay juegos con ese nombre."}
          </p>
        )}
        {!favorites && more && !error && !loading && (
          <button className="shelf-more" onClick={() => setPage((n) => n + 1)}>
            Cargar más juegos
          </button>
        )}
      </div>
    </main>
  );
}
