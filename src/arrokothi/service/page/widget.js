"use strict";
/**
 * What a website loads: a button, and the chat in a frame. The website cannot read what is in the frame or press its
 * buttons, and the frame cannot reach into the website.
 */
{
    const script = document.currentScript;
    const address = new URL(`chat/${encodeURIComponent(script.dataset["key"] ?? "")}`, script.src);
    address.searchParams.set("site", location.origin);
    const put = () => {
        const [place, button] = [document.createElement("div"), document.createElement("button")];
        let frame = null;
        Object.assign(place.style, {
            position: "fixed", right: "16px", bottom: "16px", zIndex: "2147483000", display: "flex", flexDirection: "column",
            alignItems: "flex-end", gap: "8px",
        });
        Object.assign(button.style, {
            padding: "12px 20px", border: "0", borderRadius: "24px", background: "#1f5fbf", color: "#ffffff",
            font: "600 16px system-ui, sans-serif", cursor: "pointer", boxShadow: "0 2px 10px rgb(0 0 0 / 25%)",
        });
        const turn = (open) => {
            if (open && frame === null) {
                frame = Object.assign(document.createElement("iframe"), { src: address.href, title: "Chat" });
                Object.assign(frame.style, {
                    width: "min(380px, calc(100vw - 32px))", height: "min(560px, calc(100vh - 96px))", border: "0",
                    borderRadius: "14px", boxShadow: "0 4px 24px rgb(0 0 0 / 30%)", background: "#ffffff",
                });
                // What a phone shows now, without the browser's bars. A browser from before 2023 keeps the height above.
                frame.style.height = "min(560px, calc(100dvh - 96px))";
                place.prepend(frame);
            }
            frame.style.display = open ? "block" : "none";
            button.textContent = open ? "Close" : "Chat";
            button.setAttribute("aria-expanded", String(open));
            if (open)
                frame.focus();
        };
        button.type = "button";
        button.textContent = "Chat";
        button.setAttribute("aria-expanded", "false");
        button.onclick = () => turn(button.textContent === "Chat");
        place.append(button);
        document.body.append(place);
    };
    if (document.body)
        put();
    else
        addEventListener("DOMContentLoaded", put);
}
