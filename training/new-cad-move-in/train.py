"""Trains the move-in assistant model: python3 gen.py && python3 train.py -> out/brain.onnx (int8), out/brain.json.
Same network, text encoding and training loop as ../new-bim-5d-assistant (tok.py, train.py); only the intents and phrases change."""
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
BASE = os.path.join(HERE, '..', 'new-bim-5d-assistant')
import intents  # noqa: E402,F401  this folder's, kept in sys.modules for the shared train.py
sys.path.append(BASE)
spec = importlib.util.spec_from_file_location('shared_train', os.path.join(BASE, 'train.py'))
shared = importlib.util.module_from_spec(spec)
spec.loader.exec_module(shared)

if __name__ == '__main__':
    os.chdir(HERE)
    shared.main()
