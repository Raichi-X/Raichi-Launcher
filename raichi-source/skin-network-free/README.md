# Free Raichi Skin Network

This is a small Cloudflare Worker plus D1 database for Raichi's existing skin-network protocol. It needs no Minecraft server, custom domain, or paid hosting. Cloudflare Free has daily request and database quotas; if a free quota is reached, requests pause until the quota resets. The skin images and usernames are public to compatible skin clients, so only publish skins you are comfortable sharing.

## One-time setup

1. The launcher owner opens **Settings → Online setup** and selects **Set up free network** once.
2. Complete Cloudflare sign-in in the browser opened by the PowerShell window. This setup uses Workers Free and D1 Free; do not continue if asked to upgrade or add a paid service.
3. The script stages its files in your local app-data folder, creates the database, deploys the Worker on its `workers.dev` address, and saves that address in Raichi's local setup.
4. Restart Raichi, open **Settings → Online setup**, and refresh the status. The saved service address should appear as connected.
5. Open **Skin Studio → Player sync → Raichi network**. Select a Java profile and choose **Publish selected skin**. **Apply globally** also publishes for the saved local Java names. Vanilla profiles use Raichi's Authlib skin resolver on their next launch, and compatible modded profiles can use CustomSkinLoader.
6. Everyone using the network needs the same HTTPS address. For a public release, include the verified address through its release configuration. Players can also save the same address under **Settings → Online setup**.

The first owner of an offline username claims it. Offline names cannot be proven to belong to a person, so do not rely on them as account identity. The launcher's token is stored with Windows secure storage.

## What visibility this provides

- Raichi profiles publish the selected PNG by player name. Names used in offline mode are not verified identities; the first installation to claim a name owns that network slot. Published skins and names are public.
- Raichi Vanilla profiles use Authlib Injector to look up the skin for the standard offline UUID. Compatible modded profiles can use CustomSkinLoader and the Raichi ExtraList entry. No Minecraft server plugin is needed for these viewers.
- Other players must run a Raichi build configured with the same shared network, or a compatible CustomSkinLoader setup. An unrelated unmodified vanilla client will not request the Raichi network and cannot see custom offline skins.
- The resolver changes only the client's profile-texture lookup for local/offline profiles. It does not provide an account, change server authentication, or let an offline identity join an online-mode server. Official authenticated profiles continue to use their official skin.
- For players on standard Java clients, use Skin Studio's **Minecraft account** option to export the PNG and upload it to the official account. For Java and Bedrock cross-play, the server must translate skin data through a compatible setup such as Geyser and Floodgate. Bedrock skin pack import remains a separate Dressing Room action. [Minecraft skin guide](https://www.minecraft.net/en-us/article/what-is-minecraft-skin) · [Floodgate skin support](https://geysermc.org/wiki/floodgate/features/)

Raichi writes the ExtraList entry into the selected Minecraft folder after the service is configured. Another launcher can get it from `<worker-address>/extra-list.json` and place it in `CustomSkinLoader/ExtraList`.

## Check that sharing works

1. Open `<worker-address>/health` in a browser. The response must include `"ok":true`, `"protocol":2`, and `"vanillaResolver":true`.
2. Open `<worker-address>/` in a browser. It must return Authlib metadata with a `signaturePublickey` and the exact `workers.dev` host listed in `skinDomains`.
3. On player A's PC, set the shared address, restart Raichi, choose a local player name, then apply the skin globally. The Skin Studio result must say the skin was published.
4. On player B's PC, save the same address, restart Raichi, apply a global skin once to register that local name, then launch a Vanilla profile. Join the same server both players can access. Player B should see player A's selected skin; player A should see player B's skin after B publishes one.
5. Test on an offline-mode server when using local names. A server that requires Microsoft authentication still requires a valid Microsoft account; Raichi's skin network does not change that.

If a name was claimed by another Raichi installation, the network rejects a second claim rather than silently replacing the first player's skin.

## Free limits and data

The free plan has finite daily quotas and storage; exceeding a quota pauses requests rather than upgrading the account. Keep a copy of any source skin PNG you upload. The database contains username claims, one current skin per name, and a hash of each upload token; it does not store Microsoft passwords or game access tokens. The token itself is stored encrypted by Windows secure storage on the Raichi PC.
