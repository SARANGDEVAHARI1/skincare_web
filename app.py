from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote, urlsplit
import json
import mimetypes
import os


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
DATA_FILE = ROOT / "data" / "products.json"
MAX_JSON_BODY_BYTES = 32 * 1024
MAX_CART_QUANTITY = 10


class InvalidPayload(Exception):
    pass


class PayloadTooLarge(Exception):
    pass


class LoomHandler(SimpleHTTPRequestHandler):
    server_version = "LoomHTTP/1.0"

    def do_GET(self):
        return self._handle_get(send_body=True)

    def do_HEAD(self):
        return self._handle_get(send_body=False)

    def _handle_get(self, send_body=True):
        path = unquote(urlsplit(self.path).path)

        if path == "/" or path == "/index.html":
            return self._send_file(STATIC_DIR / "index.html", base_dir=STATIC_DIR, send_body=send_body)

        if path == "/api/products":
            return self._send_json(self._load_products(), send_body=send_body)

        if path.startswith("/api/products/"):
            slug = unquote(path.removeprefix("/api/products/")).strip("/")
            product = next((item for item in self._load_products() if item["slug"] == slug), None)
            if product:
                return self._send_json(product, send_body=send_body)
            return self._send_json({"error": "Product not found"}, status=404, send_body=send_body)

        if path.startswith("/static/"):
            return self._send_file(ROOT / path.lstrip("/"), base_dir=STATIC_DIR, send_body=send_body)

        return self._send_json({"error": "Not found"}, status=404, send_body=send_body)

    def do_POST(self):
        path = unquote(urlsplit(self.path).path)
        if path != "/api/checkout":
            return self._send_json({"error": "Not found"}, status=404)

        try:
            payload = self._read_json_body()
        except PayloadTooLarge:
            return self._send_json({"error": "Request body is too large"}, status=413)
        except InvalidPayload:
            return self._send_json({"error": "Invalid JSON"}, status=400)

        products = {item["slug"]: item for item in self._load_products()}
        errors, cart_items = self._validate_checkout(payload, products)
        if errors:
            return self._send_json({"ok": False, "errors": errors}, status=400)

        subtotal = sum(item["line_total"] for item in cart_items)
        discount = 150 if subtotal >= 1999 else 0
        shipping = 0 if subtotal >= 899 else 79
        total = max(subtotal - discount + shipping, 0)

        return self._send_json(
            {
                "ok": True,
                "order_id": f"LOOM-{os.urandom(3).hex().upper()}",
                "message": "Your Loom demo order has been placed.",
                "items": cart_items,
                "subtotal": subtotal,
                "discount": discount,
                "shipping": shipping,
                "total": total,
            }
        )

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))

    def _read_json_body(self):
        try:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length > MAX_JSON_BODY_BYTES:
                raise PayloadTooLarge()
            payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
        except (ValueError, json.JSONDecodeError):
            raise InvalidPayload()
        if not isinstance(payload, dict):
            raise InvalidPayload()
        return payload

    def _load_products(self):
        with DATA_FILE.open("r", encoding="utf-8") as file:
            return json.load(file)

    def _validate_checkout(self, payload, products):
        required = ["name", "email", "phone", "address", "city", "pincode"]
        labels = {
            "name": "Name",
            "email": "Email",
            "phone": "Phone",
            "address": "Address",
            "city": "City",
            "pincode": "PIN code",
        }
        errors = {}
        cart_items = []

        for field in required:
            if not str(payload.get(field, "")).strip():
                errors[field] = f"{labels[field]} is required."

        email = str(payload.get("email", "")).strip()
        if email and ("@" not in email or "." not in email.rsplit("@", 1)[-1]):
            errors["email"] = "Enter a valid email address."

        phone = "".join(ch for ch in str(payload.get("phone", "")) if ch.isdigit())
        if phone and len(phone) < 10:
            errors["phone"] = "Enter a valid phone number."

        pincode = "".join(ch for ch in str(payload.get("pincode", "")) if ch.isdigit())
        if pincode and len(pincode) != 6:
            errors["pincode"] = "Enter a 6 digit PIN code."

        items = payload.get("items")
        if not isinstance(items, list) or not items:
            errors["items"] = "Add at least one product to the cart."
        else:
            for item in items:
                if not isinstance(item, dict):
                    errors["items"] = "Cart contains an invalid item."
                    break
                try:
                    quantity = int(item.get("quantity", 0))
                except (TypeError, ValueError):
                    quantity = 0
                product = products.get(str(item.get("slug", "")))
                if not product or quantity < 1:
                    errors["items"] = "Cart contains an invalid item."
                    break
                if quantity > MAX_CART_QUANTITY:
                    errors["items"] = f"Limit {MAX_CART_QUANTITY} units per product."
                    break
                cart_items.append(
                    {
                        "slug": product["slug"],
                        "name": product["name"],
                        "quantity": quantity,
                        "line_total": product["price"] * quantity,
                    }
                )

        return errors, cart_items

    def _send_json(self, payload, status=200, send_body=True):
        body = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self._send_security_headers()
        self.end_headers()
        if send_body:
            self.wfile.write(body)

    def _send_file(self, path, base_dir, send_body=True):
        try:
            resolved = path.resolve()
            base = base_dir.resolve()
            try:
                resolved.relative_to(base)
            except ValueError:
                return self._send_json({"error": "Not found"}, status=404, send_body=send_body)
            if not resolved.is_file():
                return self._send_json({"error": "Not found"}, status=404, send_body=send_body)

            content_type = mimetypes.guess_type(str(resolved))[0] or "application/octet-stream"
            body = resolved.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(body)))
            cache_control = "no-store" if resolved.name == "index.html" else "public, max-age=3600"
            self.send_header("Cache-Control", cache_control)
            self._send_security_headers()
            self.end_headers()
            if send_body:
                self.wfile.write(body)
        except OSError:
            return self._send_json({"error": "Not found"}, status=404, send_body=send_body)

    def _send_security_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; form-action 'self'; base-uri 'self'")


def run():
    port = int(os.environ.get("PORT", "8000"))
    host = os.environ.get("HOST", "0.0.0.0")
    address = (host, port)
    httpd = ThreadingHTTPServer(address, LoomHandler)
    print(f"Loom skincare store running at http://{address[0]}:{address[1]}")
    httpd.serve_forever()


if __name__ == "__main__":
    run()
