# Third-party materials

## Pixel detector

The neural network in [src/local/net](src/local/net) adapts [fyxme/OpenSynthID Detect v0.1](https://huggingface.co/fyxme/opensynthid-detect-0.1/tree/e1384859752c8311b8a168125ac16a3eb240d7f5). The upstream project identifies its licence as [Apache 2.0](licenses/OpenSynthID-APACHE-2.0.txt). Its [original model card](licenses/UPSTREAM.md) describes research use and important limits.

The bundled **params.bin** is a modified model. The convolution weights use symmetric eight-bit compression per output channel. It includes a further classifier and thresholds. The CPU inference path, image preprocessing and decision logic were adapted for a self-contained WebAssembly and TypeScript implementation. No official Google verification service participates in these checks.

## Decoders

The JPEG and WebP decoders include code from [jSquash](https://github.com/jamsinclair/jSquash), specifically @jsquash/jpeg 1.6.0 and @jsquash/webp 1.5.0. The JavaScript bindings were modified to use local compressed WebAssembly, avoid network access and isolate image memory per invocation. The software is based in part on the work of the Independent JPEG Group. See the [complete decoder notices and licences](licenses/DECODER-LICENSES.txt).

## Content Credentials

The embedded [Adobe Content Authenticity SDK](https://github.com/contentauth/c2pa-js) uses @contentauth/c2pa-wasm 0.15.5 under the [MIT licence](licenses/C2PA-LICENSE.txt). The bindings were adapted for offline reading. External manifest fetching and online certificate checks are disabled.

The public certificate anchors in **rebuild/records/c2pa-anchors.pem** and the embedded reader are a frozen snapshot derived from the [Coalition for Content Provenance and Authenticity public trust list](https://github.com/c2pa-org/conformance-public/tree/main/trust-list). The [source licence](https://github.com/c2pa-org/conformance-public/blob/main/LICENSE) is [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The PEM list is losslessly compressed in the reader. No private signing keys are included.

## Other dependencies

Package versions are recorded in [pnpm-lock.yaml](pnpm-lock.yaml). The respective authors retain their rights. These notices apply to the named materials. No affiliation with or endorsement by Google, Reddit, Adobe, C2PA or any other contributor is implied.
