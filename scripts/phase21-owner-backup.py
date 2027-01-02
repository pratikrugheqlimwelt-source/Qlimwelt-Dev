#!/usr/bin/env python3
"""Owner-local, read-only Qlimwelt staging backup; no hosted credentials in CI."""
import argparse
import getpass
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
import urllib.parse
from pathlib import Path
from datetime import datetime, timezone
import base64
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.exceptions import InvalidTag

STAGING_REF = "yijbhapdgndraxqxeryv"
SOURCE_SCHEMAS = {"public", "qlimwelt_phase11_recovery"}
MANAGED_TABLES = {("auth","users"), ("auth","identities"), ("storage","buckets"), ("storage","objects")}
EXCLUDED_STORAGE = {"buckets_vectors", "vector_indexes", "buckets_analytics"}

class BackupError(Exception):
    pass

def must(ok, message):
    if not ok:
        raise BackupError(message)

def sanitized_env():
    env = dict(os.environ)
    for name in list(env):
        if name.startswith("PG") or name.startswith("SUPABASE_"):
            env.pop(name, None)
    return env

def command(args, label, env=None, data=None, stdout=None):
    try:
        r = subprocess.run(args, input=data, stdout=subprocess.PIPE if stdout is None else stdout,
                           stderr=subprocess.PIPE, env=env or sanitized_env(), check=False)
    except (OSError, ValueError):
        raise BackupError(label + " could not start") from None
    # Never emit stdout/stderr from credential-bearing commands (even on failure).
    must(r.returncode == 0, label + " failed (exit " + str(r.returncode) + "); inspect privately")
    return r.stdout if stdout is None else b""

def source_url(url, fixture=False):
    p = urllib.parse.urlsplit(url)
    try:
        user, host, port = urllib.parse.unquote(p.username or ""), p.hostname, p.port
    except ValueError:
        raise BackupError("Invalid database URL") from None
    must(p.scheme in ("postgres","postgresql") and p.password and p.path == "/postgres" and not p.fragment,
         "Use the exact PostgreSQL connection string from the staging dashboard")
    if fixture:
        must(os.environ.get("CI") == "true" and host in ("127.0.0.1","localhost") and user == "postgres" and port == 54322,
             "Fixture mode only accepts a disposable loopback database in CI")
    else:
        direct = host == f"db.{STAGING_REF}.supabase.co" and user == "postgres"
        pooler = bool(re.fullmatch(r"aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com", host or "")) and user == f"postgres.{STAGING_REF}"
        must((direct or pooler) and port == 5432, "Refusing database outside the approved Qlimwelt staging project/session pooler")
    flags = urllib.parse.parse_qs(p.query, keep_blank_values=True)
    must(set(flags) <= {"sslmode"}, "Connection URL contains unsupported options; use the dashboard's standard URL")
    sslmode = flags.get("sslmode", ["disable" if fixture else "require"])[0]
    must(fixture or sslmode in ("require","verify-ca","verify-full"), "Hosted database requires encrypted TLS")
    # Explicit SSL mode for CLI as well as the psql connection.
    url = urllib.parse.urlunsplit(p._replace(query=urllib.parse.urlencode({"sslmode":sslmode})))
    env = sanitized_env()
    env.update(PGHOST=host, PGPORT=str(port or 5432), PGUSER=user,
               PGPASSWORD=urllib.parse.unquote(p.password), PGDATABASE="postgres",
               PGSSLMODE=sslmode, PGCONNECT_TIMEOUT="10",
               PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=120000")
    return url, env

def approved_storage_key(key, fixture):
    # Decode only to reject mismatched targets. The API itself verifies the signature.
    try:
        chunk = key.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(chunk + "=" * (-len(chunk) % 4)))
    except (IndexError, ValueError, TypeError):
        raise BackupError("Use the legacy service_role JWT from the exact staging project (not a publishable or other key)") from None
    must(claims.get("role") == "service_role" and (fixture or claims.get("ref") == STAGING_REF),
         "Storage credential is not the expected staging service-role key")

def query(env, sql, label="read-only database query"):
    result = command(["psql","-X","-A","-t","-w","-v","ON_ERROR_STOP=1","-c",sql], label, env)
    try:
        return json.loads(result)
    except (ValueError, TypeError):
        raise BackupError(label+" returned invalid JSON") from None

def ident(s):
    return '"' + s.replace('"','""') + '"'

def literal(s):
    return "'" + s.replace("'","''") + "'"

def table_manifest(env):
    tables = query(env, """select coalesce(jsonb_agg(jsonb_build_array(table_schema,table_name) order by table_schema,table_name),'[]')
        from information_schema.tables where table_type='BASE TABLE'
        and (table_schema in ('public','qlimwelt_phase11_recovery')
        or (table_schema='auth' and table_name in ('users','identities'))
        or (table_schema='storage' and table_name in ('buckets','objects')))""")
    must(MANAGED_TABLES <= {tuple(t) for t in tables}, "Expected auth/storage metadata tables are missing")
    must(all(s in SOURCE_SCHEMAS or (s,t) in MANAGED_TABLES for s,t in tables), "Unexpected source schema")
    parts = []
    for schema, table in tables:
        parts.append("select "+literal(schema)+" as schema_name,"+literal(table)+" as table_name,count(*) as rows,"
                     "md5(coalesce(string_agg(row_text,E'\\n' order by row_text collate \"C\"),'')) as content_digest "
                     "from (select to_jsonb(x)::text as row_text from "+ident(schema)+"."+ident(table)+" x) a")
    must(parts, "No source tables found")
    return query(env, "select jsonb_agg(to_jsonb(m) order by schema_name,table_name) from ("+" union all ".join(parts)+") m")

def objects_manifest(env):
    return query(env, """select coalesce(jsonb_agg(jsonb_build_object('bucket',bucket_id,'name',name,
        'size',metadata->>'size','updated_at',updated_at,'version',version) order by bucket_id,name),'[]')
        from storage.objects""")

def optional_config_manifest(env):
    # The presence of jobs, Vault or specialized storage means the archive alone is not a complete recovery.
    candidates = query(env, """select coalesce(jsonb_agg(jsonb_build_array(table_schema,table_name)),'[]')
      from information_schema.tables where
      (table_schema='vault' and table_name='secrets') or (table_schema='cron' and table_name='job')
      or (table_schema='storage' and table_name in ('buckets_vectors','vector_indexes','buckets_analytics'))
      or (table_schema='supabase_migrations' and table_name='schema_migrations')""")
    result = {}
    for s,t in candidates:
        if s == "supabase_migrations":
            # Preserve history by explicit export; if absent, do not invent it.
            result["standard_migrations"] = query(env, "select coalesce(jsonb_agg(to_jsonb(x) order by x.version),'[]') from "+ident(s)+"."+ident(t)+" x")
        else:
            result[s+"."+t] = query(env, "select to_jsonb(count(*)) from "+ident(s)+"."+ident(t))
    result.setdefault("standard_migrations", None)
    result["extensions"] = query(env,"select coalesce(jsonb_agg(jsonb_build_array(extname,extversion) order by extname),'[]') from pg_extension")
    result["postgres_version"] = query(env,"select to_jsonb(current_setting('server_version'))")
    return result

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise BackupError("Unexpected redirect from storage API; no credential forwarded")

def download_object(base, key, obj, path):
    bucket, name = obj["bucket"], obj["name"]
    enc = lambda x: urllib.parse.quote(x, safe="")
    url = base + "/storage/v1/object/authenticated/" + enc(bucket) + "/" + "/".join(enc(x) for x in name.split("/"))
    req = urllib.request.Request(url, headers={"apikey":key,"Authorization":"Bearer "+key,"Accept-Encoding":"identity"})
    opener = urllib.request.build_opener(NoRedirect)
    digest = hashlib.sha256()
    size = 0
    try:
        with opener.open(req, timeout=60) as r, path.open("xb") as f:
            while block := r.read(1024*1024):
                f.write(block); digest.update(block); size += len(block)
    except (OSError, urllib.error.URLError):
        raise BackupError("Private storage object download failed; backup not accepted") from None
    must(obj["size"] is None or (str(obj["size"]).isdigit() and int(obj["size"]) == size),
         "Storage object metadata length differs from downloaded bytes")
    return {"bytes":size,"sha256":digest.hexdigest()}

def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        while b := f.read(1024*1024):
            digest.update(b)
    return digest.hexdigest()

COPY_HEADER = re.compile(r'^COPY\s+("(?:[^"]|"")+"|[a-zA-Z_][\w$]*)\.("(?:[^"]|"")+"|[a-zA-Z_][\w$]*)\s*\(.*\)\s+FROM\s+stdin;\s*$', re.I)
def decode_ident(x): return x[1:-1].replace('""','"') if x.startswith('"') else x.lower()

def copy_counts(path):
    counts, current = {}, None
    with path.open("r", encoding="utf-8", errors="strict", newline=None) as f:
        for line in f:
            if current is not None:
                if line.rstrip("\r\n") == "\\.":
                    current = None
                else:
                    counts[current] += 1
            else:
                match = COPY_HEADER.match(line.rstrip("\r\n"))
                if match:
                    current = tuple(decode_ident(x) for x in match.groups())
                    must(current not in counts, "Duplicate COPY section")
                    counts[current] = 0
    must(current is None, "Truncated COPY section")
    return counts

def verify_copy_counts(directory, manifest):
    counts = copy_counts(directory / "data.sql")
    for row in manifest["tables"]:
        key = (row["schema_name"], row["table_name"])
        must(counts.get(key) == row["rows"], "Dump COPY content is missing or count differs for "+ ".".join(key))

MAGIC=b"QLIMBAK1"
SALT_BYTES=16
NONCE_BYTES=12
TAG_BYTES=16
HEADER_BYTES=len(MAGIC)+SALT_BYTES+NONCE_BYTES

def archive_key(passphrase,salt):
    # Standard scrypt KDF, 256-bit key, 128 MiB memory, per-archive random salt.
    return hashlib.scrypt(passphrase.encode("utf-8"),salt=salt,n=2**17,r=8,p=1,
                          maxmem=256*1024*1024,dklen=32)

class EncryptingWriter:
    def __init__(self, out, encryptor):
        self.out=out; self.encryptor=encryptor
    def write(self,data):
        self.out.write(self.encryptor.update(data)); return len(data)
    def flush(self):
        self.out.flush()

def pack_encrypt(directory, destination, passphrase):
    # AES-256-GCM with a random nonce and salt; archive header authenticated as AAD.
    salt=os.urandom(SALT_BYTES); nonce=os.urandom(NONCE_BYTES)
    head=MAGIC+salt+nonce
    enc=Cipher(algorithms.AES(archive_key(passphrase,salt)),modes.GCM(nonce)).encryptor()
    enc.authenticate_additional_data(head)
    with destination.open("xb") as out:
        out.write(head)
        with tarfile.open(fileobj=EncryptingWriter(out,enc), mode="w|") as tar:
            for child in sorted(directory.iterdir()):
                tar.add(child,arcname=child.name,recursive=True)
        out.write(enc.finalize());out.write(enc.tag)
        out.flush();os.fsync(out.fileno())

def decrypt_to_temporary(archive, passphrase, plaintext):
    with archive.open("rb") as src:
        head=src.read(HEADER_BYTES)
        must(len(head)==HEADER_BYTES and head.startswith(MAGIC),"Invalid backup header")
        salt=head[len(MAGIC):len(MAGIC)+SALT_BYTES];nonce=head[-NONCE_BYTES:]
        total=archive.stat().st_size
        must(total>HEADER_BYTES+TAG_BYTES,"Truncated encrypted archive")
        src.seek(-TAG_BYTES,os.SEEK_END);tag=src.read(TAG_BYTES);src.seek(HEADER_BYTES)
        dec=Cipher(algorithms.AES(archive_key(passphrase,salt)),modes.GCM(nonce,tag)).decryptor()
        dec.authenticate_additional_data(head)
        remaining=total-HEADER_BYTES-TAG_BYTES
        try:
            while remaining:
                b=src.read(min(1024*1024,remaining))
                must(b,"Truncated ciphertext")
                plaintext.write(dec.update(b));remaining-=len(b)
            plaintext.write(dec.finalize())
        except InvalidTag:
            raise BackupError("Incorrect passphrase or damaged archive") from None
        plaintext.seek(0)

def verify_archive(archive, passphrase, expected_manifest=None, extract_to=None):
    # Do not parse or extract a single tar entry until GCM authenticates every byte.
    # Temporary plaintext lives only on the owner-confirmed encrypted volume.
    with tempfile.TemporaryFile(dir=archive.parent) as plain:
        decrypt_to_temporary(archive,passphrase,plain)
        seen, manifest = {}, None
        with tarfile.open(fileobj=plain,mode="r:") as tar:
            for member in tar:
                if member.isdir(): continue
                must(member.isfile() and chr(92) not in member.name and not member.name.startswith("/") and ".." not in Path(member.name).parts,
                     "Unsafe archive entry")
                must(member.name not in seen, "Duplicate archive entry")
                f=tar.extractfile(member)
                must(f is not None,"Unreadable archive entry")
                if member.name=="manifest.json":
                    must(member.size<=16*1024*1024,"Invalid oversized manifest")
                    b=f.read(); manifest=json.loads(b); seen[member.name]=hashlib.sha256(b).hexdigest()
                else:
                    h=hashlib.sha256()
                    while block:=f.read(1024*1024): h.update(block)
                    seen[member.name]=h.hexdigest()
            must(isinstance(manifest,dict) and (expected_manifest is None or manifest==expected_manifest),"Manifest does not match capture")
            must({k:v for k,v in seen.items() if k!="manifest.json"}==manifest["files"],"Archive checksum or file set mismatch")
            if extract_to is not None:
                # The destination must be newly created and empty. Never restore over an existing file.
                must(extract_to.is_dir() and not any(extract_to.iterdir()),"Recovery directory must be new and empty")
                for member in tar.getmembers():
                    if member.isdir(): continue
                    target=extract_to/member.name
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with tar.extractfile(member) as f, target.open("xb") as dst:
                        shutil.copyfileobj(f,dst,1024*1024)
        return manifest

def dump_database(directory, url):
    helptext = command(["supabase","db","dump","--help"],"Supabase dump help").decode("utf-8", "replace")
    flag = "--remote" if "--remote" in helptext else "--db-url" if "--db-url" in helptext else None
    must(flag is not None,"Unsupported Supabase CLI; install current official version")
    common = ["supabase","db","dump",flag,url]
    tasks = [
        ("roles.sql",["--role-only"]),
        ("schema.sql",[]),
        ("data.sql",["--data-only","--use-copy"]+sum((["-x","storage."+t] for t in sorted(EXCLUDED_STORAGE)),[])),
        ("auth_storage.sql",["--schema","auth,storage"]),
    ]
    for filename, opts in tasks:
        path=directory/filename
        command(common+["-f",str(path)]+opts,"database export "+filename)
        must(path.is_file() and path.stat().st_size>0,"Empty or missing database export "+filename)

def private_dir(p):
    path=Path(p).expanduser().resolve()
    must(path.is_dir(),"Output directory must already exist on owner-controlled encrypted storage")
    must((path.stat().st_mode & 0o077)==0,"Set directory permissions to owner-only (chmod 700)")
    return path

def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output-dir",required=True,help="Existing owner-only directory on encrypted storage")
    parser.add_argument("--fixture",action="store_true",help=argparse.SUPPRESS)
    parser.add_argument("--verify-archive",type=Path,help="Verify an existing encrypted archive locally")
    parser.add_argument("--extract-for-restore",action="store_true",help="After authentication, extract a verified archive to a fresh local recovery directory")
    args=parser.parse_args()
    root=private_dir(args.output_dir)
    if args.verify_archive:
        must(sys.stdin.isatty() and sys.stderr.isatty(),"Run verification in a private interactive terminal")
        archive=args.verify_archive.expanduser().resolve()
        must(archive.is_file() and archive.parent==root,"Archive must be inside the confirmed private encrypted output directory")
        must(input("Type ENCRYPTED-LOCAL to confirm this destination is owner-controlled encrypted local storage: ")=="ENCRYPTED-LOCAL","Cancelled")
        phrase=getpass.getpass("Archive passphrase (not displayed): ")
        out=None
        if args.extract_for_restore:
            out=Path(tempfile.mkdtemp(prefix="qlimwelt-restore-",dir=root))
        try:
            manifest=verify_archive(archive,phrase,extract_to=out)
        except Exception:
            if out: shutil.rmtree(out)
            raise
        print("ARCHIVE VERIFIED; database restore is still unverified.")
        print("Tables:",len(manifest["tables"]),"Storage objects:",len(manifest["objects"]))
        if out: print("Private recovery directory:",out.name)
        return
    must(not args.extract_for_restore,"--extract-for-restore requires --verify-archive")
    for tool in ("supabase","docker","psql"):
        must(shutil.which(tool), "Required local tool missing: "+tool)
    if args.fixture:
        must(os.environ.get("CI")=="true","Fixture is CI-only")
        url,key,phrase=(os.environ["QLIMWELT_FIXTURE_DB_URL"],os.environ["QLIMWELT_FIXTURE_STORAGE_KEY"],os.environ["QLIMWELT_FIXTURE_PASSPHRASE"])
        base="http://127.0.0.1:54321"
    else:
        must(sys.stdin.isatty() and sys.stderr.isatty(),"Run capture in a private interactive terminal")
        confirm=input("Confirm this is the approved Qlimwelt STAGING project, builds remain locked, writes are paused, and the destination is encrypted local storage. Type QLIMWELT-STAGING: ")
        must(confirm=="QLIMWELT-STAGING","Cancelled without contacting any database")
        url=getpass.getpass("Staging database connection URL (not displayed): ")
        key=getpass.getpass("Staging legacy service_role JWT (not displayed): ")
        phrase=getpass.getpass("Choose a backup encryption passphrase (at least 20 characters): ")
        must(len(phrase)>=20 and phrase==getpass.getpass("Confirm encryption passphrase: "),"Passphrase mismatch or too short")
        base=f"https://{STAGING_REF}.supabase.co"
    url,env=source_url(url,args.fixture)
    approved_storage_key(key,args.fixture)
    when=datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    dest=root/f"qlimwelt-staging-{when}.qlimbak"
    with tempfile.TemporaryDirectory(prefix=".qlimwelt-capture-",dir=root) as temp:
        work=Path(temp)
        print("1/4: Collecting source inventory (read only)",flush=True)
        before=table_manifest(env); objs=objects_manifest(env); config=optional_config_manifest(env)
        print("2/4: Exporting roles, schema, data, and Auth/Storage definitions",flush=True)
        dump_database(work,url)
        (work/"objects").mkdir()
        exported=[]
        print("3/4: Exporting private storage bytes and verifying source consistency",flush=True)
        for i,obj in enumerate(objs):
            name=f"objects/{i:08d}.bin"
            exported.append({**obj,"file":name,**download_object(base,key,obj,work/name)})
        must(before==table_manifest(env) and objs==objects_manifest(env) and config==optional_config_manifest(env),
             "Source changed during export; do not accept this inconsistent backup")
        manifest={"format":"qlimwelt-owner-backup-v1","project_ref":"synthetic-fixture" if args.fixture else STAGING_REF,
                  "captured_at":when,"tables":before,"objects":exported,"configuration":config,
                  "restore_verified":False}
        verify_copy_counts(work,manifest)
        manifest["files"]={str(p.relative_to(work)):sha256_file(p) for p in work.rglob("*") if p.is_file()}
        (work/"manifest.json").write_text(json.dumps(manifest,indent=2,sort_keys=True),encoding="utf-8")
        partial=dest.with_suffix(".qlimbak.incomplete")
        print("4/4: Encrypting and independently decrypting to verify archive checksums",flush=True)
        try:
            pack_encrypt(work,partial,phrase)
            verify_archive(partial,phrase,manifest)
            partial.rename(dest)
        finally:
            if partial.exists(): partial.unlink()
    print("CAPTURE VERIFIED (not a restore test).")
    print("Tables checked:",len(before),"Storage objects verified:",len(exported))
    print("Encrypted archive:",dest.name)
    print("Archive SHA-256:",sha256_file(dest))
    print("Keep passphrase separately. Follow recovery runbook for local disposable restore before backend activation.")

if __name__=="__main__":
    try:
        main()
    except BackupError as e:
        print("STOP:",e,file=sys.stderr)
        sys.exit(1)
    except (KeyboardInterrupt, EOFError):
        print("Cancelled. No hosted changes.",file=sys.stderr)
        sys.exit(1)
    except Exception:
        # A traceback could contain paths, credentials, or other private information.
        print("STOP: Unexpected local backup error; review privately. No backup accepted.",file=sys.stderr)
        sys.exit(1)
