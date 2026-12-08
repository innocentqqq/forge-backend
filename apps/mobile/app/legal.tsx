import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { StyleSheet } from '../lib/themed-style-sheet';
import {
  AppHeader,
  Body,
  Card,
  CardTitle,
  PageTitle,
  Screen,
  SpecLabel,
} from '../components/ui';
import { layout } from '../lib/theme';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const isPrivacy = doc === 'privacy';

  return (
    <Screen>
      <AppHeader back />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <SpecLabel>FORGE LEGAL</SpecLabel>
          <PageTitle>{isPrivacy ? 'Privacy Policy' : 'Terms of Service'}</PageTitle>
        </View>

        {isPrivacy ? (
          <>
            <Card>
              <CardTitle>What we collect</CardTitle>
              <Body>
                Forge stores your account profile (email, name, optional phone), uploaded 3D model
                files, print orders, and per-order messages so customers and print providers can
                coordinate fulfillment.
              </Body>
            </Card>
            <Card>
              <CardTitle>Location &amp; contact privacy</CardTitle>
              <Body>
                Individual providers’ exact pickup addresses and contact phone numbers are stored
                separately and shared with a customer only after the provider accepts an order.
                Public search displays an approximate location (~500 m radius).
              </Body>
            </Card>
            <Card>
              <CardTitle>3D model storage</CardTitle>
              <Body>
                Uploaded STL and OBJ files are kept in private storage accessible only to you and
                the provider fulfilling an order that references your model. You may delete unused
                models at any time from your model library.
              </Body>
            </Card>
          </>
        ) : (
          <>
            <Card>
              <CardTitle>Marketplace estimates</CardTitle>
              <Body>
                Prices and completion times displayed on Forge are estimates calculated from mesh
                volume and provider rates. Final quotes, slicing adjustments, and pickup times are
                confirmed directly by the print provider.
              </Body>
            </Card>
            <Card>
              <CardTitle>Prohibited items &amp; IP</CardTitle>
              <Body>
                Customers must have rights to print any uploaded 3D model. Weapons, illegal parts,
                and unsafe items are strictly prohibited and may be declined by any provider.
              </Body>
            </Card>
            <Card>
              <CardTitle>Order handoff &amp; cancellation</CardTitle>
              <Body>
                Orders can be cancelled before pickup is ready. Once a print is picked up, confirm
                pickup in the app so the provider can close the order and you can leave a verified
                review.
              </Body>
            </Card>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: 16, paddingBottom: 48, gap: 14 },
  intro: { gap: 6 },
});
