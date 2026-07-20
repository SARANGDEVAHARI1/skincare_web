# Loom Skincare Store

A dependency-free Python ecommerce demo for Loom skincare. It includes a responsive storefront, editable product catalog, filters, product detail dialog, persistent cart, and demo checkout API.

## Run

Use the bundled Python runtime available in this Codex workspace:

```powershell
& 'C:\Users\saran\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe' app.py
```

Then open:

```text
http://127.0.0.1:8000/
```

## Edit Products

Product data lives in:

```text
data/products.json
```

Each product references a local image in:

```text
static/assets/
```

## Visual Check

If Chrome is installed, this command starts the app temporarily and refreshes screenshots in `screenshots/`:

```powershell
& 'C:\Users\saran\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\visual_check.cjs
```
