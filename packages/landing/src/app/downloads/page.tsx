import type { Metadata } from 'next';
import type { FC } from 'react';

import {
  PiAppleLogo,
  PiPackage,
  PiBrain,
  PiLinuxLogo,
  PiTerminal,
  PiWindowsLogo,
} from 'react-icons/pi';
import DownloadsTemplate from '@/components/templates/DownloadsTemplate';
import type { DownloadCell } from '@/components/templates/DownloadsTemplate';

export const metadata: Metadata = {
  title: 'Downloads',
  description:
    'Download Neuro Imagers — a local-first EEG, MEG, and MRI workbench — as a desktop app or CLI.',
  alternates: { canonical: '/downloads/' },
};

const GITHUB = 'https://github.com/hieudoanm/neuro.imagers';
const RELEASES = `${GITHUB}/releases/latest/download`;
const RELEASE_PAGE = `${GITHUB}/releases/latest`;

const CLI: DownloadCell[] = [
  {
    name: 'macOS (Silicon)',
    icon: PiAppleLogo,
    desc: 'Apple Silicon Macs — M1 and later.',
    assets: [
      {
        label: 'Apple Silicon',
        href: `${RELEASES}/cli-neuro-aarch64-apple-darwin`,
      },
    ],
  },
  {
    name: 'macOS (Intel)',
    icon: PiAppleLogo,
    desc: 'Intel-based Macs.',
    assets: [
      { label: 'Intel', href: `${RELEASES}/cli-neuro-x86_64-apple-darwin` },
    ],
  },
  {
    name: 'Linux',
    icon: PiLinuxLogo,
    desc: 'x86_64 GNU/Linux distributions.',
    assets: [
      {
        label: 'x86_64',
        href: `${RELEASES}/cli-neuro-x86_64-unknown-linux-gnu`,
      },
      {
        label: 'ARM64',
        href: `${RELEASES}/cli-neuro-aarch64-unknown-linux-gnu`,
      },
    ],
  },
  {
    name: 'Windows',
    icon: PiWindowsLogo,
    desc: 'Windows 10/11, x86_64.',
    assets: [
      {
        label: '.exe',
        href: `${RELEASES}/cli-neuro-x86_64-pc-windows-msvc.exe`,
      },
      {
        label: 'ARM64 (.exe)',
        href: `${RELEASES}/cli-neuro-aarch64-pc-windows-msvc.exe`,
      },
    ],
  },
];

const DESKTOP_X64: DownloadCell[] = [
  {
    name: 'macOS (Intel)',
    icon: PiAppleLogo,
    desc: 'Intel-based Macs.',
    assets: [
      {
        label: '.dmg',
        href: `${RELEASES}/desktop-neuro-x86_64-apple-darwin.dmg`,
      },
      {
        label: '.app.zip',
        href: `${RELEASES}/desktop-neuro-x86_64-apple-darwin.app.zip`,
      },
    ],
  },
  {
    name: 'Linux',
    icon: PiLinuxLogo,
    desc: 'x86_64 GNU/Linux distributions.',
    assets: [
      {
        label: '.deb',
        href: `${RELEASES}/desktop-neuro-x86_64-unknown-linux-gnu.deb`,
      },
      {
        label: '.rpm',
        href: `${RELEASES}/desktop-neuro-x86_64-unknown-linux-gnu.rpm`,
      },
      {
        label: '.AppImage',
        href: `${RELEASES}/desktop-neuro-x86_64-unknown-linux-gnu.AppImage`,
      },
    ],
  },
  {
    name: 'Windows',
    icon: PiWindowsLogo,
    desc: 'Windows 10/11, x86_64.',
    assets: [
      {
        label: 'MSI',
        href: `${RELEASES}/desktop-neuro-x86_64-pc-windows-msvc.msi`,
      },
      {
        label: 'Setup (.exe)',
        href: `${RELEASES}/desktop-neuro-x86_64-pc-windows-msvc-setup.exe`,
      },
    ],
  },
];

const DESKTOP_ARM: DownloadCell[] = [
  {
    name: 'macOS (Apple Silicon)',
    icon: PiAppleLogo,
    desc: 'Apple Silicon Macs — M1 and later.',
    assets: [
      {
        label: '.dmg',
        href: `${RELEASES}/desktop-neuro-aarch64-apple-darwin.dmg`,
      },
      {
        label: '.app.zip',
        href: `${RELEASES}/desktop-neuro-aarch64-apple-darwin.app.zip`,
      },
    ],
  },
  {
    name: 'Linux (ARM64)',
    icon: PiLinuxLogo,
    desc: 'ARM64 GNU/Linux distributions.',
    assets: [
      {
        label: '.deb',
        href: `${RELEASES}/desktop-neuro-aarch64-unknown-linux-gnu.deb`,
      },
      {
        label: '.rpm',
        href: `${RELEASES}/desktop-neuro-aarch64-unknown-linux-gnu.rpm`,
      },
      {
        label: '.AppImage',
        href: `${RELEASES}/desktop-neuro-aarch64-unknown-linux-gnu.AppImage`,
      },
    ],
  },
  {
    name: 'Windows (ARM64)',
    icon: PiWindowsLogo,
    desc: 'Windows 11 on ARM.',
    assets: [
      {
        label: 'MSI',
        href: `${RELEASES}/desktop-neuro-aarch64-pc-windows-msvc.msi`,
      },
      {
        label: 'Setup (.exe)',
        href: `${RELEASES}/desktop-neuro-aarch64-pc-windows-msvc-setup.exe`,
      },
    ],
  },
];

const MODELS: DownloadCell[] = [];

const Downloads: FC = () => (
  <DownloadsTemplate
    title="Download Neuro Imagers"
    tagline="A local-first workbench for EEG, MEG, and MRI — desktop app or CLI. Recordings never leave your machine."
    releaseUrl={RELEASE_PAGE}
    sections={[
      { icon: PiTerminal, title: 'CLI', cells: CLI, dropdown: true },
      {
        icon: PiPackage,
        title: 'Desktop (x86_64)',
        cells: DESKTOP_X64,
        dropdown: true,
      },
      {
        icon: PiPackage,
        title: 'Desktop (ARM)',
        cells: DESKTOP_ARM,
        dropdown: true,
      },
      ...(MODELS.length > 0
        ? [{ icon: PiBrain, title: 'Models', cells: MODELS }]
        : []),
    ]}
    panels={[
      {
        icon: PiAppleLogo,
        title: 'macOS: unsigned app workaround',
        body: (
          <>
            The macOS builds are not signed or notarized, so Gatekeeper will
            block the first launch. Either right-click the app and choose{' '}
            <strong>Open</strong>, or remove the quarantine attribute:
          </>
        ),
        command:
          'xattr -dr com.apple.quarantine /Applications/Neuro Imagers.app',
      },
    ]}
  />
);

export default Downloads;
