import * as ImageManipulator from 'expo-image-manipulator';

const maxBase64Length = 1_400_000;

export async function preparePhoto(uri: string, sourceWidth: number, sourceHeight: number) {
  const portrait = sourceHeight > sourceWidth;
  const longestSide = Math.max(sourceWidth, sourceHeight);
  let longest = Math.min(1920, longestSide);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: portrait ? { height: longest } : { width: longest } }],
      { compress: attempt === 0 ? 0.78 : 0.58, format: ImageManipulator.SaveFormat.JPEG, base64: true },
    );
    if (result.base64 && result.base64.length <= maxBase64Length) {
      return { uri: result.uri, base64: result.base64 };
    }
    longest = Math.floor(longest * 0.78);
    if (longest < 240) break;
  }
  throw new Error('Photo exceeds the upload size limit');
}
