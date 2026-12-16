"""Create local deployment credentials without printing their values."""
import pathlib
import secrets

root = pathlib.Path(__file__).resolve().parents[1]
destination = root / '.env'
if destination.exists():
    print('Existing .env preserved.')
else:
    values = {key: secrets.token_hex(24) for key in ('MYSQL_ROOT_PASSWORD', 'MYSQL_PASSWORD', 'REDIS_PASSWORD')}
    destination.write_text('\n'.join(key + '=' + value for key, value in values.items()) + '\nWINTER_BIND=127.0.0.1\n', encoding='utf-8')
    print('Deployment credentials created in the project .env file.')
