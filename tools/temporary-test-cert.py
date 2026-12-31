import datetime as dt, ipaddress,json
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec
k=ec.generate_private_key(ec.SECP256R1())
n=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,"localhost")])
now=dt.datetime.now(dt.timezone.utc)
c=x509.CertificateBuilder().subject_name(n).issuer_name(n).public_key(k.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-dt.timedelta(minutes=1)).not_valid_after(now+dt.timedelta(minutes=15)).add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address("127.0.0.1"))]),False).sign(k,hashes.SHA256())
print(json.dumps(dict(cert=c.public_bytes(ser.Encoding.PEM).decode(),key=k.private_bytes(ser.Encoding.PEM,ser.PrivateFormat.PKCS8,ser.NoEncryption()).decode())))
