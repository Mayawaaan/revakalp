import test from "node:test";
import assert from "node:assert/strict";
import { resolveOrderedProductImages } from "../src/controllers/adminControllers/admin.product.controller.js";

test("reorders existing product images using imageOrder manifest", () => {
    const currentImages = [
        "https://cdn.example.com/a.jpg",
        "https://cdn.example.com/b.jpg",
        "https://cdn.example.com/c.jpg",
    ];

    const result = resolveOrderedProductImages({
        currentImages,
        existingImages: currentImages,
        hasExistingField: true,
        imageOrderRaw: JSON.stringify([
            { type: "existing", url: "https://cdn.example.com/c.jpg" },
            { type: "existing", url: "https://cdn.example.com/a.jpg" },
            { type: "existing", url: "https://cdn.example.com/b.jpg" },
        ]),
        uploadedNewUrls: [],
    });

    assert.equal(result.shouldUpdate, true);
    assert.deepEqual(result.finalImageUrls, [
        "https://cdn.example.com/c.jpg",
        "https://cdn.example.com/a.jpg",
        "https://cdn.example.com/b.jpg",
    ]);
    assert.deepEqual(result.imagesToDelete, []);
});

test("interleaves newly uploaded images ahead of and between existing images", () => {
    const currentImages = [
        "https://cdn.example.com/old1.jpg",
        "https://cdn.example.com/old2.jpg",
        "https://cdn.example.com/removed.jpg",
    ];
    const uploadedNewUrls = [
        "https://cdn.example.com/new-cover.jpg",
        "https://cdn.example.com/new-middle.jpg",
    ];

    const result = resolveOrderedProductImages({
        currentImages,
        existingImages: [
            "https://cdn.example.com/old2.jpg",
            "https://cdn.example.com/old1.jpg",
        ],
        hasExistingField: true,
        imageOrderRaw: JSON.stringify([
            { type: "new", fileIndex: 0 },
            { type: "existing", url: "https://cdn.example.com/old2.jpg" },
            { type: "new", fileIndex: 1 },
            { type: "existing", url: "https://cdn.example.com/old1.jpg" },
        ]),
        uploadedNewUrls,
    });

    assert.equal(result.shouldUpdate, true);
    assert.deepEqual(result.finalImageUrls, [
        "https://cdn.example.com/new-cover.jpg",
        "https://cdn.example.com/old2.jpg",
        "https://cdn.example.com/new-middle.jpg",
        "https://cdn.example.com/old1.jpg",
    ]);
    assert.deepEqual(result.imagesToDelete, ["https://cdn.example.com/removed.jpg"]);
});

test("replaces all existing images with newly uploaded images cleanly", () => {
    const currentImages = [
        "https://cdn.example.com/old1.jpg",
        "https://cdn.example.com/old2.jpg",
    ];
    const uploadedNewUrls = [
        "https://cdn.example.com/fresh1.jpg",
        "https://cdn.example.com/fresh2.jpg",
    ];

    const result = resolveOrderedProductImages({
        currentImages,
        existingImages: undefined,
        hasExistingField: false,
        imageOrderRaw: JSON.stringify([
            { type: "new", fileIndex: 1 },
            { type: "new", fileIndex: 0 },
        ]),
        uploadedNewUrls,
    });

    assert.equal(result.shouldUpdate, true);
    assert.deepEqual(result.finalImageUrls, [
        "https://cdn.example.com/fresh2.jpg",
        "https://cdn.example.com/fresh1.jpg",
    ]);
    assert.deepEqual(result.imagesToDelete, currentImages);
});

test("ignores untrusted URLs in imageOrder and appends any unreferenced new uploads", () => {
    const currentImages = ["https://cdn.example.com/real.jpg"];
    const uploadedNewUrls = ["https://cdn.example.com/uploaded.jpg"];

    const result = resolveOrderedProductImages({
        currentImages,
        hasExistingField: true,
        imageOrderRaw: JSON.stringify([
            { type: "existing", url: "https://evil.example.com/injected.jpg" },
            { type: "existing", url: "https://cdn.example.com/real.jpg" },
        ]),
        uploadedNewUrls,
    });

    assert.equal(result.shouldUpdate, true);
    assert.deepEqual(result.finalImageUrls, [
        "https://cdn.example.com/real.jpg",
        "https://cdn.example.com/uploaded.jpg",
    ]);
    assert.deepEqual(result.imagesToDelete, []);
});

test("falls back to existingImages + appended uploadedNewUrls when imageOrder is omitted", () => {
    const currentImages = [
        "https://cdn.example.com/a.jpg",
        "https://cdn.example.com/b.jpg",
    ];

    const result = resolveOrderedProductImages({
        currentImages,
        existingImages: ["https://cdn.example.com/a.jpg"],
        hasExistingField: true,
        imageOrderRaw: undefined,
        uploadedNewUrls: ["https://cdn.example.com/c.jpg"],
    });

    assert.equal(result.shouldUpdate, true);
    assert.deepEqual(result.finalImageUrls, [
        "https://cdn.example.com/a.jpg",
        "https://cdn.example.com/c.jpg",
    ]);
    assert.deepEqual(result.imagesToDelete, ["https://cdn.example.com/b.jpg"]);
});
