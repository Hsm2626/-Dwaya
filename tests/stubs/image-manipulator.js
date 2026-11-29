// expo-image-manipulator is not needed by the logic tests (fingerprints are tested from raw pixels).
module.exports = { ImageManipulator: { manipulate() { throw new Error('not available in tests'); } }, SaveFormat: { JPEG: 'jpeg', PNG: 'png' } };
