# The Metronome Mark Database

The Metronome Mark Database is the project of constituting a database of metronome marks and time signatures for classical music compositions. It aims at being a useful tool for musical research.

The data for a piece are the following :
- **Piece** : basic information about the piece (composer, title, date of composition, etc.)
- **Piece versions** : the different versions of a piece, which may differ in terms of instrumentation or time signature. A Piece Version is described with its movements and sections if any.
- **Metronome mark Source** : describe the source of metronome mark (manuscript, first edition, etc.). Related to this source are the following data :
  - the **Piece Versions** that appears in this source
  - the **Contributors** to this source (editor, publisher, etc.)
  - the **Metronome Marks** that appears in this source
  - the **Fastest notes** for each section of the related piece versions, expressed in terms of _Number of notes per bar_ for :
    - the fastest _structural_ notes
    - the fastest _staccato_ notes
    - the fastest _repeated_ notes
    - the fastest _ornamental_ notes

## Getting Started

Rn the development server:

```bash
npm run dev
```

## How can I make a dump of the production database and download it

1. In the Neon Project Dashboard, click **Connect** and uncheck **Connection pooling** to get the direct connection string.
2. Run:

```bash
pg_dump -Fc -v -d "<neon_database_connection_string>" -f <dump_file_name>
```

## Automated Weekly Database Backup

A local automation dumps the Neon production database with `pg_dump`, saves it to `~/Documents/MMDB/db_dump`, uploads it to the shared Google Drive folder (`Database dump`) via `rclone` (remote `gdrive-mmdb`), and sends a desktop notification (`notify-send`).

### Files
- **Backup script**: `~/.local/bin/mmdb-neon-backup.sh`
- **Config & secrets (`chmod 600`)**: `~/.config/mmdb-backup/neon.env` (Neon URL, local dump directory, `rclone` remote, Drive folder ID)
- **Systemd units**: `~/.config/systemd/user/mmdb-neon-backup.service` and `~/.config/systemd/user/mmdb-neon-backup.timer`

### Schedule
- Triggered every **Monday at 10:00** by the `systemd --user` timer (`OnCalendar=Mon *-*-* 10:00:00`).
- `Persistent=true` catches up on the next login if the machine was off; the service retries up to 3 times on failure.

### Manage
- **Run manually**: `systemctl --user start mmdb-neon-backup.service`
- **Check next run / logs**: `systemctl --user list-timers mmdb-neon-backup.timer` and `journalctl --user -u mmdb-neon-backup.service -n 50`
- **Modify**: edit `~/.local/bin/mmdb-neon-backup.sh` or `~/.config/mmdb-backup/neon.env` directly; if you edit the `.timer` or `.service` unit, reload with `systemctl --user daemon-reload`
- **Stop / disable**: `systemctl --user disable --now mmdb-neon-backup.timer` (re-enable with `enable --now`)
