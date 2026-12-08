import { createFileRoute } from "@tanstack/react-router";
import { RetroShelf } from "../components/retro-shelf";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>) => ({
    sys: typeof s.sys === "string" ? s.sys : "nes",
    fav: s.fav === "1" ? "1" : "",
  }),
  component: Home,
});

function Home() {
  const { sys, fav } = Route.useSearch();
  return <RetroShelf key={sys + fav} sys={sys} favorites={fav === "1"} home="./" />;
}
