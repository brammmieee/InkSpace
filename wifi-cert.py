"""Generate a workstation-only TLS key and export the public, single-use CA."""
import datetime as dt
import ipaddress
import os
import sys
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

address = ipaddress.IPv4Address(sys.argv[1])
directory = Path(sys.argv[2])
os.umask(0o077)
directory.mkdir(mode=0o700, parents=True, exist_ok=True)
if any(directory.iterdir()):
    raise SystemExit("Use an empty directory to avoid replacing existing keys.")
now = dt.datetime.now(dt.timezone.utc)
issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "InkSpace local pairing")])
root = ec.generate_private_key(ec.SECP256R1())
key = ec.generate_private_key(ec.SECP256R1())


def certificate(subject, public, ca):
    builder = (x509.CertificateBuilder().subject_name(subject).issuer_name(issuer)
               .serial_number(x509.random_serial_number()).public_key(public)
               .not_valid_before(now - dt.timedelta(minutes=5))
               .not_valid_after(now + dt.timedelta(days=365))
               .add_extension(x509.BasicConstraints(ca, 0 if ca else None), critical=True)
               .add_extension(x509.KeyUsage(not ca, False, False, False, False,
                                            ca, ca, False, False), critical=True)
               .add_extension(x509.SubjectKeyIdentifier.from_public_key(public), False)
               .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(root.public_key()), False))
    if not ca:
        builder = (builder.add_extension(x509.SubjectAlternativeName([x509.IPAddress(address)]), False)
                   .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), False))
    return builder.sign(root, hashes.SHA256())


ca = certificate(issuer, root.public_key(), True)
leaf = certificate(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, str(address))]), key.public_key(), False)
(directory / "key.pem").write_bytes(key.private_bytes(ser.Encoding.PEM, ser.PrivateFormat.PKCS8, ser.NoEncryption()))
(directory / "cert.pem").write_bytes(leaf.public_bytes(ser.Encoding.PEM))
# Never store the CA private key.
Path(sys.argv[3]).open("xb").write(ca.public_bytes(ser.Encoding.DER))
