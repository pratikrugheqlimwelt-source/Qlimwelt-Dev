#!/usr/bin/env python3
"""CI-only restore of a synthetic archive to a fresh local Supabase instance."""
import importlib.util,json,os,re,subprocess,tempfile,urllib.parse,urllib.request
from pathlib import Path

spec=importlib.util.spec_from_file_location("backup",Path(__file__).with_name("phase21-owner-backup.py"))
backup=importlib.util.module_from_spec(spec);spec.loader.exec_module(backup)

assert os.environ.get("CI")=="true"
root=Path(os.environ["RUNNER_TEMP"])
source=root/"owner-backup-fixture"
archive,=source.glob("*.qlimbak")
status=json.loads((root/"phase21-restore-status.json").read_text())
api=urllib.parse.urlsplit(status["API_URL"])
assert api.hostname in ("127.0.0.1","localhost") and api.scheme=="http" and api.port==54321
url,env=backup.source_url(status["DB_URL"],fixture=True)
key=status["SERVICE_ROLE_KEY"]
backup.approved_storage_key(key,True)
assert backup.query(env,"select to_jsonb(count(*)) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")==0
assert backup.query(env,"select to_jsonb(count(*)) from auth.users")==0
write_env=env.copy();write_env.pop("PGOPTIONS",None)
def apply(*args):
    p=subprocess.run(["psql","-X","-w","-v","ON_ERROR_STOP=1","--single-transaction",*args],
                     env=write_env,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if p.returncode:
        # This test rejects every non-loopback source/target and contains synthetic data only.
        lines=p.stderr.decode("utf-8","replace").splitlines()
        print("Synthetic SQL restore diagnostics:", "\n".join(x for x in lines if "ERROR:" in x or "DETAIL:" in x)[-1500:])
        raise RuntimeError("Synthetic database restore failed")

with tempfile.TemporaryDirectory(prefix="restore-fixture-",dir=root) as tmp:
    work=Path(tmp)
    manifest=backup.verify_archive(archive,"synthetic fixture encryption phrase only",extract_to=work)
    assert manifest["project_ref"]=="synthetic-fixture" and len(manifest["objects"])==1
    assert len(manifest["configuration"]["standard_migrations"])==16
    privileges=work/"privileges.sql"
    privileges.write_text("\n".join("alter default privileges for role postgres in schema public revoke all on "+kind+" from anon, authenticated, service_role;" for kind in ("tables","sequences","functions")))
    apply("-f",str(privileges),"-f",str(work/"roles.sql"),"-f",str(work/"schema.sql"),
          "-c","SET session_replication_role = replica","-f",str(work/"data.sql"))
    # Only restore known Qlimwelt custom Auth/Storage objects; never replay managed schema definitions wholesale.
    raw=(work/"auth_storage.sql").read_text()
    custom=[]
    for statement in re.findall(r'^CREATE (?:POLICY|(?:OR REPLACE )?TRIGGER)\b[\s\S]*?;\s*$',raw,flags=re.M):
        if re.match(r'^CREATE POLICY\s+"?evidence_storage_(?:select|insert|delete)"?\s+ON\s+"?storage"?\."?objects"?\b',statement,re.I) or re.match(r'^CREATE (?:OR REPLACE )?TRIGGER\s+"?on_auth_user_created"?\s',statement,re.I):
            custom.append(statement.strip())
    assert len(custom)==4,"Custom auth/storage policies or trigger not extracted exactly"
    custom_path=work/"custom.sql";custom_path.write_text("\n\n".join(custom)+"\n")
    apply("-f",str(custom_path))
    restored=backup.table_manifest(env)
    expected=manifest["tables"]
    if restored!=expected:
        old={(x["schema_name"],x["table_name"]):x for x in expected}
        new={(x["schema_name"],x["table_name"]):x for x in restored}
        print("Synthetic restore table mismatches:",[k for k in sorted(old.keys()|new.keys()) if old.get(k)!=new.get(k)])
        raise RuntimeError("Restored table counts/content digests differ")
    print("PASS: synthetic SQL restore, all inventoried table counts and content digests match")
    print("PASS: custom Auth trigger and three private Storage policies restored")
    for i,obj in enumerate(manifest["objects"]):
        enc=lambda x:urllib.parse.quote(x,safe="")
        dest=api.geturl()+"/storage/v1/object/"+enc(obj["bucket"])+"/"+"/".join(enc(x) for x in obj["name"].split("/"))
        with urllib.request.urlopen(urllib.request.Request(dest,data=(work/obj["file"]).read_bytes(),
             headers={"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/octet-stream","x-upsert":"true"},method="POST"),timeout=30) as response:
            assert response.status in (200,201)
        # Object service updates its own version/updated_at upon rehydration; byte-level evidence is authoritative.
        again=backup.download_object(api.geturl(),key,obj,work/f"rehydrated-{i}.bin")
        assert again=={"bytes":obj["bytes"],"sha256":obj["sha256"]}
    assert {(x["bucket"],x["name"],x["size"]) for x in backup.objects_manifest(env)}=={(x["bucket"],x["name"],x["size"]) for x in manifest["objects"]}
    print("PASS: restored private object paths, sizes and SHA-256 digests match source")
    # Exercise app authorization schema after recovery; exact source recovery remains owner-only.
    apply("-f",str(Path(__file__).resolve().parent.parent/"supabase/tests/phase10_workspace_rls.sql"))
    print("PASS: role/tenant fixture checks on recovered synthetic database")
