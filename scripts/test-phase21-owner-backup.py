#!/usr/bin/env python3
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("backup",Path(__file__).with_name("phase21-owner-backup.py"))
backup=importlib.util.module_from_spec(spec);spec.loader.exec_module(backup)

class TestBackup(unittest.TestCase):
    def test_stage_guard(self):
        ref=backup.STAGING_REF
        good=f"postgresql://postgres:fake@db.{ref}.supabase.co:5432/postgres"
        url,env=backup.source_url(good)
        self.assertEqual(env["PGSSLMODE"],"require")
        pool=f"postgresql://postgres.{ref}:fake@aws-0-eu-central-1.pooler.supabase.com:5432/postgres"
        self.assertIn("sslmode=require",backup.source_url(pool)[0])
        for bad in (
            "postgresql://postgres:fake@db.other.supabase.co:5432/postgres",
            f"postgresql://postgres:fake@db.{ref}.supabase.co:6543/postgres",
            f"postgresql://postgres.{ref}:fake@attacker.example:5432/postgres",
            f"postgresql://postgres:fake@db.{ref}.supabase.co:5432/postgres?sslmode=disable",
            "postgresql://postgres:fake@127.0.0.1:54322/postgres",
        ):
            with self.assertRaises(backup.BackupError): backup.source_url(bad)
    def test_copy_counts(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"data.sql";p.write_text('COPY "public"."a" ("id", "v") FROM stdin;\n1\thello\\nworld\n2\t\\N\n\\.\nCOPY auth.users (id) FROM stdin;\n\\.\n')
            self.assertEqual(backup.copy_counts(p),{("public","a"):2,("auth","users"):0})
            with self.assertRaises(backup.BackupError):
                backup.verify_copy_counts(Path(t),{"tables":[{"schema_name":"public","table_name":"a","rows":3}]})
            p.write_text("COPY public.a (id) FROM stdin;\n1\n")
            with self.assertRaises(backup.BackupError):backup.copy_counts(p)
    def test_archive(self):
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);source=root/"source";source.mkdir()
            (source/"data.sql").write_bytes(b"synthetic only")
            (source/"objects").mkdir()
            (source/"objects"/"00000000.bin").write_bytes(b"\x00\x01synthetic\xff")
            files={str(p.relative_to(source)):backup.sha256_file(p) for p in source.rglob("*") if p.is_file()}
            manifest={"files":files,"restore_verified":False}
            (source/"manifest.json").write_text(json.dumps(manifest))
            out=root/"test.tar.gpg";phrase="synthetic fixture passphrase 12345678"
            backup.pack_encrypt(source,out,phrase)
            self.assertEqual(backup.verify_archive(out,phrase,manifest),manifest)
            with self.assertRaises(Exception):backup.verify_archive(out,"wrong password")
            b=bytearray(out.read_bytes());b[len(b)//2]^=1;out.write_bytes(b)
            with self.assertRaises(Exception):backup.verify_archive(out,phrase)

if __name__=="__main__":unittest.main()
