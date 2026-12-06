# Security policy — Telemax Secure
This fork is experimental. Do not connect valuable accounts until you have tested isolation, reviewed the source and verified network behavior. Report vulnerabilities privately to the repository owner via GitHub private vulnerability reporting if enabled; do not post tokens, phone numbers, logs or messages in public issues.
## Deployment
Use rootless Docker under a dedicated Linux account, SSH key authentication and preferably SSH MFA. Never expose the local administrator panel publicly. Each tenant needs its own bot, private group, session key and volume. The host administrator is trusted and can access tenant data. The Telegram group membership is a confidentiality boundary; an owner-ID check does not hide messages from other members.
The text filter is heuristic, does not inspect images and cannot guarantee secret removal. Outbound network restrictions and a complete audit remain outstanding. Legacy upstream installers and updaters are unsupported in this fork. Only use reviewed release source.

The secure Compose profile rejects non-public DNS results for direct MAX connections and disables MAX proxy overrides. This is not a host/container-wide egress firewall. IPv6 DNS64-only installations may fail. See deploy/PREFLIGHT.md for age-encrypted backups and remaining checks. Do not expose the admin UI publicly.
