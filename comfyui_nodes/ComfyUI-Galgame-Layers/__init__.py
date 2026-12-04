"""Original task-scoped PSD output adapter for ComfyUI-See-through."""
import os
import struct
import uuid
import zlib
from pathlib import Path
from PIL import Image


def psd_bytes(width, height, layers):
    """Write RGB8 PSD with RGBA raster layers (bottom to top input).

    Preserve ag-psd / See-through bottom-to-top layer order. ZIP each channel; no external
    PSD library, global latest-output pointer, or image-generation fallback.
    """
    if not 2 <= width <= 4096 or not 2 <= height <= 4096 or not 1 <= len(layers) <= 128:
        raise ValueError("Invalid layered canvas")
    pack = struct.pack
    composite = Image.new("RGBA", (width, height))
    for layer in layers:
        composite.alpha_composite(layer["image"], (layer["left"], layer["top"]))
    records, pixels = [], []
    for layer in layers:
        img = layer["image"].convert("RGBA")
        left, top = layer["left"], layer["top"]
        if left < 0 or top < 0 or left + img.width > width or top + img.height > height:
            raise ValueError("Layer outside canvas")
        channels = [pack(">H", 2) + zlib.compress(b.tobytes()) for b in img.split()]
        name = layer["name"].encode("ascii", "replace")[:255]
        pascal = bytes([len(name)]) + name
        pascal += b"\0" * (-len(pascal) % 4)
        unicode_name = layer["name"].encode("utf-16-be")
        luni = pack(">I", len(unicode_name) // 2) + unicode_name
        extra = pack(">II", 0, 0) + pascal + b"8BIMluni" + pack(">I", len(luni)) + luni
        extra += b"\0" * (len(extra) % 2)
        record = pack(">iiiiH", top, left, top + img.height, left + img.width, 4)
        for cid, channel in zip([0, 1, 2, -1], channels):
            record += pack(">hI", cid, len(channel))
        record += b"8BIMnorm" + bytes([255, 0, 0, 0]) + pack(">I", len(extra)) + extra
        records.append(record)
        pixels.extend(channels)
    info = pack(">h", -len(layers)) + b"".join(records + pixels)
    info += b"\0" * (len(info) % 2)
    mask = pack(">I", len(info)) + info + pack(">I", 0)
    header = b"8BPS" + pack(">H", 1) + b"\0" * 6 + pack(">HIIHH", 4, height, width, 8, 3)
    return header + pack(">II", 0, 0) + pack(">I", len(mask)) + mask + pack(">H", 0) + b"".join(b.tobytes() for b in composite.split())


class GalgameSaveLayeredPSD:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"parts": ("SEETHROUGH_PARTS",), "filename_prefix": ("STRING", {"default": "galgame"})}}
    RETURN_TYPES = ()
    FUNCTION = "save"
    CATEGORY = "Galgame/Live2D"
    OUTPUT_NODE = True

    def save(self, parts, filename_prefix="galgame"):
        import folder_paths
        height, width = map(int, parts["frame_size"])
        items = sorted(parts["tag2pinfo"].items(), key=lambda x: x[1].get("depth_median", 1), reverse=True)
        layers = []
        for name, part in items:
            if part.get("img") is None:
                continue
            image = Image.fromarray(part["img"].astype("uint8")).convert("RGBA")
            xy = part.get("xyxy", [0, 0, image.width, image.height])
            layers.append({"name": str(name), "image": image, "left": int(xy[0]), "top": int(xy[1])})
        data = psd_bytes(width, height, layers)
        if len(data) > 128 * 1024 * 1024:
            raise ValueError("PSD exceeds 128 MiB; lower decomposition resolution")
        # Prefix is a label only; never interpret user input as a directory.
        safe = "".join(c for c in filename_prefix[:60] if c.isascii() and (c.isalnum() or c in "_-")) or "galgame"
        name = safe + "_" + uuid.uuid4().hex + ".psd"
        output = Path(folder_paths.get_output_directory()) / name
        temp = output.with_suffix(".part")
        temp.write_bytes(data)
        os.replace(temp, output)
        return {"ui": {"galgame_psd": [{"filename": name, "subfolder": "", "type": "output", "width": width, "height": height, "layers": len(layers)}]}}


NODE_CLASS_MAPPINGS = {"GalgameSaveLayeredPSD": GalgameSaveLayeredPSD}
NODE_DISPLAY_NAME_MAPPINGS = {"GalgameSaveLayeredPSD": "Galgame Save Layered PSD"}
