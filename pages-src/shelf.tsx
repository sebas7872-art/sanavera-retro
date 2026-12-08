import * as React from "react";
import { createRoot } from "react-dom/client";
import { RetroShelf } from "../src/components/retro-shelf";

const params = new URLSearchParams(location.search);
createRoot(document.getElementById("shelf")!).render(
  <RetroShelf
    sys={params.get("sys") || "nes"}
    favorites={params.get("fav") === "1"}
    home="./index.html"
  />,
);
