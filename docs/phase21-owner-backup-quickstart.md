# Qlimwelt — zero-cost owner-local backup quickstart

**Do not send a database URL, password, legacy service-role key, archive, encryption passphrase or extracted contents to chat, GitHub or other shared services.** Use a trusted owner device with full-disk encryption or an encrypted local volume. Do not store backups in the repository, synced folders, public CI or plaintext shared drives.

The helper targets the already approved staging project only. It never modifies the source database, auth, storage, production, or Catly. It rejects inconsistent source data and verifies encrypted archive checksums. Capture verification is **not** a completed local restore.

## One-time setup (macOS/Linux)

Install the official Supabase CLI (version 3.8.0+), a compatible PostgreSQL client (17+), Python 3.11+ and a local Docker engine using the providers' official installation guides. Use a local free setup consistent with your organization's license; do not purchase anything. See [Supabase CLI getting started](https://supabase.com/docs/guides/local-development/cli/getting-started) and [backup documentation](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

In a local copy of the branch `feature/phase-21-pilot-acceptance`, create a virtual environment and install the pinned official encryption library:

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install cryptography==50.0.0
```

Create an owner-only destination **on encrypted local storage outside the repository**. For example, if your home volume is encrypted:

```bash
mkdir -p "$HOME/Qlimwelt-private-backups"
chmod 700 "$HOME/Qlimwelt-private-backups"
python scripts/phase21-owner-backup.py --output-dir "$HOME/Qlimwelt-private-backups"
```

Type the explicit staging acknowledgement. Use the exact approved Qlimwelt staging project's **Connect > Session pooler** connection string with its current password and its legacy service-role JWT (from the staging project API keys page, not another project). The script prompts locally without echoing the credentials. Keep the backup passphrase in an owner-controlled password manager. Pause all staging writes during capture and keep the hosted app locked. The CLI may expose a connection URL briefly in local process arguments; run only on a trusted single-user owner machine. The source DB URL and storage credential are never printed, committed or archived.

The archive includes logical role/schema/data dumps, separate Auth/Storage definitions, standard migration history if present, private recovery schema, per-table counts/digests for the inspected app schemas and essential auth/storage tables, and separately downloaded private object bytes with sizes and SHA-256 hashes. It compares before/after source manifests and the dump COPY row counts. The versioned `.qlimbak` format uses scrypt-derived AES-256-GCM encryption, authenticated header, random salt/nonce and an encrypted manifest. Temporary dump/decrypt files live on the encrypted owner volume. Preserve the script with the encrypted archive, keep its passphrase separately, and keep an independent owner-controlled encrypted copy.

The helper explicitly reports **CAPTURE VERIFIED (not a restore test)**. It cannot recreate managed settings, external services, Vault/cron settings or specialized storage automatically; inspect the archived configuration manifest for these items and follow the official restore guide.

## Verify or extract for an isolated recovery rehearsal

```bash
python scripts/phase21-owner-backup.py --output-dir "$HOME/Qlimwelt-private-backups" \
  --verify-archive "$HOME/Qlimwelt-private-backups/ACTUAL_FILENAME.qlimbak"
```

To create a fresh owner-only local recovery directory after authenticated decryption, additionally pass `--extract-for-restore`. Never use your staging or production DB as a recovery target. Follow [the Phase 21 recovery runbook](phase21-pilot-acceptance.md) and [Supabase's self-hosted restore procedure](https://supabase.com/docs/guides/self-hosting/restore-from-platform) to restore roles, schema/data, custom auth/storage policies and actual private objects into a completely isolated local Supabase instance. Compare the archived counts/digests, object paths and SHA-256 hashes after restore. Do not deploy any dumped credentials, restored tokens, active jobs or emails outside the local recovery rehearsal. Remove the extracted private files from the encrypted volume when the rehearsal ends; keep the encrypted archive.

Send only a sanitized completion report (success/failure, counts and whether actual disposable database + private object restore matched), not passwords, object names or archive contents. Until that evidence is available, **the hosted pilot backend must remain locked**.
