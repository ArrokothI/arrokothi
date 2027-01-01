// The key stands after the # of the private link. It leaves the address bar at once, and stays in this tab.
if (location.hash) {
  sessionStorage.setItem("key", location.hash.slice(1));
  history.replaceState(null, "", "/");
}
window.onhashchange = () => location.reload(); // the link was opened again in this tab

async function ask(path, body) {
  const headers = { authorization: `Bearer ${sessionStorage.getItem("key")}`, "content-type": "application/json" };
  const reply = await fetch(path, body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers });
  const answer = await reply.json();
  if (!reply.ok) throw new Error(answer.why);
  return answer;
}

const act = (name, body) => ask(`/v1/${name}`, { request_key: crypto.randomUUID(), ...body });
const say = (words) => (document.querySelector("[role=alert]").textContent = words);

function line(text, ...buttons) {
  const item = document.createElement("li");
  item.append(text, ...buttons);
  return item;
}

function button(words, doing) {
  const made = document.createElement("button");
  made.textContent = words;
  made.onclick = () => doing().then(look, (error) => say(error.message));
  return made;
}

let shown = "";

async function look() {
  try {
    const [{ approvals }, kept] = await Promise.all([ask("/v1/approval.list", {}), ask("/notes")]);
    say("");
    const news = JSON.stringify([approvals, kept]);
    if (news === shown) return; // so that no button goes away under somebody's finger
    shown = news;
    const decide = ({ request, request_hash }, approve) =>
      act("approval.decide", { action_id: request.action_id, request_hash, approve });
    document.querySelector("#waiting").replaceChildren(
      ...approvals.map((each) =>
        line(`${each.request.arguments.text} `, button("Keep", () => decide(each, true)), button("Drop", () => decide(each, false)))),
    );
    document.querySelector("#kept").replaceChildren(...kept.map((text) => line(text)));
  } catch (error) {
    say(error.message);
  }
}

document.querySelector("form").onsubmit = async (event) => {
  event.preventDefault();
  const form = event.target;
  try {
    await act("execution.create", { blueprint: "notebook@1", payload: { text: form.text.value } });
    form.reset();
  } catch (error) {
    say(error.message);
  }
};

look();
setInterval(look, 1000);
