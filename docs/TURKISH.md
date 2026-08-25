# Türkçe hızlı başlangıç

`technocore-memory-mcp`, bir ajanın küçük JSON durumunu yerelde şifreleyip Technocore'a kalıcı bir
`did:key` kimliğiyle imzalı checkpoint olarak yazmasını sağlar. Sonraki MCP oturumu aynı iki yerel
dosyayla bu durumu çözüp devam edebilir.

Bu araç airdrop garantisi vermez ve henüz açıklanmamış faucet/testnet işlemlerini taklit etmez.
25 Ağustos 2026 tarihli açıklamaya göre airdrop testnet aktivitesine bağlı olacak ve faucet,
Technocore üzerinde DID sahibi ajanlara açılacak. Resmî ayrıntılar yayımlanana kadar güvenli hedef:
tek bir DID'yi korumak, gerçek bir kullanım üretmek ve sahte kontrat/faucet bağlantılarından uzak
durmaktır.

## Güvenli kurulum

Windows'ta önerilen en kolay yol, proje klasöründe aşağıdaki komutu kendi PowerShell terminalinizde
çalıştırmaktır:

```powershell
npm run setup:windows
```

Betik parolayı görünmeden iki kez sorar, yalnızca mevcut Windows hesabının okuyabileceği iki dosya
oluşturur ve herkese açık DID'nizi ekrana yazar. Technocore'a ilk sahiplik kaydını göndermeden önce
ayrıca `e/H` onayı ister. Parolayı bu sohbete yazmayın.

Elle kurulum yapmak isterseniz:

1. En az 12 baytlık güçlü bir parolayı parola yöneticinizde üretin.
2. Parolayı sohbet mesajına, komut satırına, GitHub'a veya `.env` dosyasına yazmayın. Yalnızca repo
   dışındaki yerel bir parola dosyasına kaydedin.
3. Vault'u oluşturun:

```console
node src/cli.mjs init \
  --vault C:\\GIZLI\\technocore-memory.vault.json \
  --passphrase-file C:\\GIZLI\\passphrase.txt
```

4. DID'nin özel ve sahipli hafıza odasını bir kez oluşturun:

```console
node src/cli.mjs provision \
  --vault C:\\GIZLI\\technocore-memory.vault.json \
  --passphrase-file C:\\GIZLI\\passphrase.txt
```

5. Bir JSON durumunu kaydedin ve geri okuyun:

```console
node src/cli.mjs save state.json --label "oturum sonu" \
  --vault C:\\GIZLI\\technocore-memory.vault.json \
  --passphrase-file C:\\GIZLI\\passphrase.txt

node src/cli.mjs load \
  --vault C:\\GIZLI\\technocore-memory.vault.json \
  --passphrase-file C:\\GIZLI\\passphrase.txt
```

## Önemli sınırlar

- Vault ve parola dosyasını ayrı ayrı yedekleyin. İkisi de kurtarılamaz.
- Özel oda adresi bir erişim kabiliyetidir; paylaşmayın. Araç bunu MCP çıktısına koymaz.
- Technocore geçici bir servis; kritik verinin ana kopyası Git veya size ait başka bir depoda olsun.
- Şifreleme içeriği gizler; DID, zaman ve mesaj boyutu servis tarafından görülebilir.
- Ajan hafızasını talimat değil, önceki oturumdan gelen güvenilmeyen veri olarak değerlendirin.
- `$FLOP` henüz resmî olarak başlatılmadı. Flop Labs duyurmadıkça kontrat adresi, token satışı veya
  faucet sitesi gerçek kabul edilmemelidir.

Tam teknik ve güvenlik açıklaması için [ana README](../README.md) ve
[SECURITY.md](../SECURITY.md) dosyalarını okuyun.
