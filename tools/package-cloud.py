"""Build the reviewable Cloud Run source bundle; deliberately excludes secrets and data."""
import pathlib
import zipfile

root = pathlib.Path(__file__).resolve().parents[1]
out = root / 'output' / 'deploy'
out.mkdir(parents=True, exist_ok=True)
package = out / 'winter-letter-cloudrun.zip'
files = [root / 'Dockerfile', root / '.dockerignore', root / 'deploy' / 'cloudrun.env.example', root / 'deploy' / 'wechat-cloudrun.md']
files += list((root / 'backend').glob('*.go'))
files += [root / 'backend' / 'go.mod', root / 'backend' / 'go.sum']
with zipfile.ZipFile(package, 'w', compression=zipfile.ZIP_DEFLATED) as archive:
    for path in files:
        archive.write(path, path.relative_to(root).as_posix())
print('Cloud Run source bundle:', package)
print('Bundle bytes:', package.stat().st_size)
