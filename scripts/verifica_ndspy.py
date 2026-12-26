"""Confronta due ROM con ndspy, una libreria indipendente dal nostro motore.

Uso: python3 scripts/verifica_ndspy.py originale.nds modificata.nds percorso [percorso...]
Solo i percorsi indicati possono essere diversi. Richiede: pip install ndspy
"""
import sys

import ndspy.rom


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    prima = ndspy.rom.NintendoDSRom.fromFile(sys.argv[1])
    dopo = ndspy.rom.NintendoDSRom.fromFile(sys.argv[2])
    attesi = {prima.filenames.idOf(p) for p in sys.argv[3:]}
    if None in attesi:
        sys.exit("Percorso non trovato nella ROM originale.")

    diversi = {i for i, (a, b) in enumerate(zip(prima.files, dopo.files)) if a != b}
    ok = (
        len(prima.files) == len(dopo.files)
        and str(prima.filenames) == str(dopo.filenames)
        and prima.arm9 == dopo.arm9
        and prima.arm7 == dopo.arm7
        and diversi == attesi
    )
    print(f"{len(prima.files)} file, diversi: {sorted(diversi)}, attesi: {sorted(attesi)}")
    print("OK" if ok else "ERRORE")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
