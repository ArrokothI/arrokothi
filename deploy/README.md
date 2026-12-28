# Run ArrokothI on your Mac or on a server

On your Mac you can try everything. On a server the chat is there day and night, and other people can open it.

In both, the agent's emails go to a test list, which your page shows. No real company gets one yet. So this is for trying and for showing, with invented names and numbers. The last section says [what is missing for real visitors](#before-real-visitors-use-it).

## On your Mac

1. Open the app Terminal and install [uv](https://docs.astral.sh/uv/). It gets Python and everything else that the program needs:

   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   ```

   Then close the window and open a new one. Only a new window finds `uv`.

2. Get the program. If macOS offers to install its developer tools, accept, and run this again afterwards:

   ```bash
   git clone --branch planner/execution-layer https://github.com/ArrokothI/arrokothi
   ```

3. Go into its folder. Every command that begins with `uv run` works only there, so do this in each new window:

   ```bash
   cd arrokothi
   ```

4. Start the program:

   ```bash
   uv run arrokothi serve
   ```

   It prints a private link. Open it: you play the visitor in the chat, and the business owner in the inbox.

5. To see the chat on a website, open a second window, go into the folder, and start a made-up one. Then open <http://localhost:8002>:

   ```bash
   uv run arrokothi website example
   ```

Ctrl-C stops each of them. What was said and decided stays, and the next start goes on with it.

The agent follows a script until you [give it a real model](../src/arrokothi/README.md#with-a-real-model). Then you can also [build an agent of your own](../src/arrokothi/README.md#building-an-agent-without-code), under **Agents** on your page. Only you can open these pages. To show the chat to somebody else, put it on a server.

## On a server

You need three things:

- **A server** with Ubuntu 26.04 and 1 GB of memory, which you reach with `ssh`, and where you may use `sudo`. If your provider has a firewall, let in the ports 22, 80 and 443, and nothing else.
- **A web address for the chat,** such as `chat.example.com`. Where you manage your domain, add an `A` record for it with the server's IP address.
- **A key for the model.** The README says [how to get one](../src/arrokothi/README.md#with-a-real-model).

### 1. Install the program

Run these on the server. The first one keeps the chat's address for the later ones, so put your own there. After a new login, run it again:

```bash
CHAT=chat.example.com
```

Install Postgres for the data, nginx, which lets the visitors in, and certbot, which gets the certificate for `https`:

```bash
sudo apt update && sudo apt install -y git postgresql nginx certbot python3-certbot-nginx
```

Make a user and a database for the program. It needs no password: Postgres sees which user asks.

```bash
sudo adduser --system --group --home /srv/arrokothi --shell /bin/bash arrokothi
sudo -u postgres createuser arrokothi
sudo -u postgres createdb --owner arrokothi arrokothi
```

Write its settings. If you leave out the line with the model, the agent follows a script and needs no key:

```bash
sudo -u arrokothi tee /srv/arrokothi/settings <<EOF
ARROKOTHI_DATABASE=postgresql:///arrokothi
ARROKOTHI_VISITORS_ADDRESS=https://$CHAT
ARROKOTHI_MODEL=gemini-3.5-flash-lite
EOF
```

Now become that user. The line where you type then begins with `arrokothi@`:

```bash
sudo -iu arrokothi
```

Get uv and the program:

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
. ~/.local/bin/env
git clone --branch planner/execution-layer https://github.com/ArrokothI/arrokothi app
cd app
uv sync --no-dev
```

Make the folder for its keys. Then give this user the settings and the command `arrokothi` at every login:

```bash
mkdir -p ~/.config/arrokothi
cat >> ~/.profile <<'EOF'
set -a; . ~/settings; set +a
PATH=~/app/.venv/bin:$PATH
EOF
. ~/.profile
```

If you named a model, store its key. The command asks for it and does not show it:

```bash
arrokothi key gemini
```

Go back to your own user:

```bash
exit
```

### 2. Keep it running

This starts the program now, after a crash, and whenever the server starts:

```bash
sudo cp /srv/arrokothi/app/deploy/arrokothi.service /etc/systemd/system/
sudo systemctl enable --now arrokothi
```

Look at it. It should say `active (running)`:

```bash
systemctl status arrokothi --no-pager
```

### 3. Let visitors in

Tell nginx about the chat's address:

```bash
sudo sed "s/chat.example.com/$CHAT/" /srv/arrokothi/app/deploy/nginx.conf | sudo tee /etc/nginx/conf.d/arrokothi.conf
sudo systemctl reload nginx
```

Get the certificate. certbot asks for your email address, and whether you accept the terms of Let's Encrypt. Later it renews the certificate by itself:

```bash
sudo certbot --nginx -d $CHAT
```

Now open `https://chat.example.com/widget.js` in your browser, with your address. You should see a page of code.

Only nginx and SSH can be reached from outside. To check it, list what listens on the server. Every line that does not begin with `127.` or `[::1]` should end in `:22`, `:80` or `:443`:

```bash
sudo ss -Htln | awk '{print $4}'
```

### 4. Open your own page

Your page has no way in from the internet. SSH leads you there. Run this on your own computer, with your name on the server and its address. It prints nothing and stays open:

```bash
ssh -N -L 8000:127.0.0.1:8000 YOU@SERVER
```

The program's log has your private link. This shows it, on the server:

```bash
sudo journalctl -u arrokothi | grep '/#' | tail -1
```

Open the link on your own computer. It works while the `ssh` command runs, and stays the same. Whoever may read the server's log can read it too.

If `ssh` says that the address is in use, ArrokothI runs on your computer as well. Stop it there first.

### 5. Put the chat on your website

**An agent that you built:** open it on your page, under **Agents**, and publish it. Then name your website's address, and what visitors read when the chat cannot go on.

**The lead agent,** which comes with the program: run this on the server, with the same two things:

```bash
sudo -iu arrokothi arrokothi website add https://www.example.com --message "Please call us: 555-0100"
```

Both give you one line. Put it at the end of your website's pages, before `</body>`. The README has [more about the chat and its limits](../src/arrokothi/README.md#the-chat-on-a-website).

`https://www.example.com` and `https://example.com` are two addresses. If your website has both, name both.

## Look after the server

**See what the program reports:**

```bash
sudo journalctl -u arrokothi -f
```

**Change a setting.** Edit the file, then start the program again. What was said and decided stays:

```bash
sudo nano /srv/arrokothi/settings
sudo systemctl restart arrokothi
```

**Get a newer version of the program:**

```bash
sudo -iu arrokothi bash -c 'cd app && git pull && uv sync --no-dev'
sudo cp /srv/arrokothi/app/deploy/arrokothi.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl restart arrokothi
```

Postgres and nginx belong to Ubuntu, which usually installs their security updates by itself. The program goes on when Postgres starts again.

**Give a website the new agent.** The chat on a website keeps the agent that it was made with. An agent that you built gets its new version when you publish it on your page. The lead agent needs a command after you changed the model or got a newer version of the program. This shows the website's key:

```bash
sudo -iu arrokothi arrokothi website list
```

New conversations start with the new agent once you name that key:

```bash
sudo -iu arrokothi arrokothi website deploy KEY
```

**Keep a copy of the data.** This writes one file. Keep it on another computer, because it is no help on a broken disk:

```bash
sudo -u postgres pg_dump -Fc arrokothi > copy.dump
```

**Go back to a copy.** This deletes what the database has now:

```bash
sudo systemctl stop arrokothi
sudo -u postgres dropdb arrokothi
sudo -u postgres createdb --owner arrokothi arrokothi
sudo -u postgres pg_restore --dbname arrokothi < copy.dump
sudo systemctl start arrokothi
```

The program then knows nothing of what came after the copy. That includes emails that went out: it can ask for the same yes again, and send the same email a second time.

## When something does not work

| What you see | What to do |
| --- | --- |
| The status of the program is `failed` | Its last lines say why, such as a setting that is wrong. Correct it in `/srv/arrokothi/settings` and start the program again |
| certbot says that it cannot reach the address | The `A` record does not work yet, or a firewall closes port 80. `getent ahostsv4 chat.example.com` should print the server's IP address |
| "The chat is not available right now" | nginx works, and the program does not run. Look at its status |
| No chat button on the website | Open `https://chat.example.com/widget.js` with your address. If it works, look for the line in the page's source. A content security policy of the website has to allow the chat's address |
| "This chat is not set up for this website" | The page's address is not one of those that you named for this chat. For an agent that you built, add it on your page, under "Change it". For the lead agent, make a new line with `website add` that names them all |
| The agent does not answer | Your page says why under the conversation, such as a key that the model's provider refuses |

## Before real visitors use it

- **No email leaves.** A lead is only on your page, so nobody is told about it. A real email service comes with a later version.
- **The model's key.** On Google's free tier nothing personal may be sent, because people may read it. Real visitors need a [paid key](../src/arrokothi/README.md#third-party-software).
- **Old conversations stay.** Nothing deletes them yet, and they contain names and phone numbers.
- **The agent can be wrong.** Read [the known limits](../src/arrokothi/README.md#known-limits), and look through its conversations first.
