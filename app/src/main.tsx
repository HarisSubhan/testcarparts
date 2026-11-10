import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";

const router = getRouter();
declare module "@tanstack/react-router" { interface Register { router: typeof router } }
const node = document.getElementById("root");
if (!node) throw new Error("Application root was not found");
ReactDOM.createRoot(node).render(<React.StrictMode><RouterProvider router={router} /></React.StrictMode>);
